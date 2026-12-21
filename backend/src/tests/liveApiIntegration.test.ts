import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { createApp } from '../app.js';
import { groqTestConnection } from '../services/ai/groqService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SAMPLE_DIR = path.resolve(__dirname, '../../../sample-data');

const app = createApp();

describe('MAYA Live Enterprise API Integration Tests (MongoDB Atlas + Gemini + Groq)', () => {
  let token = '';
  const createdDatasetIds: string[] = [];

  beforeAll(async () => {
    await connectDatabase();
    const res = await request(app).post('/api/auth/session');
    expect(res.status).toBe(200);
    token = res.body.token;
  }, 30000);

  afterAll(async () => {
    for (const id of createdDatasetIds) {
      await request(app).delete(`/api/datasets/${id}`).set('Authorization', `Bearer ${token}`);
    }
    await disconnectDatabase();
  }, 20000);

  it('verifies health endpoint and MongoDB Atlas connectivity', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.database).toBe('connected');
  });

  it('verifies live Groq API and Whisper Large V3 Turbo availability', async () => {
    const status = await groqTestConnection();
    expect(status.ok).toBe(true);
    expect(status.whisperAvailable).toBe(true);
  }, 20000);

  it('executes full assessment workflow: upload -> scan -> fix version -> dashboard -> direct insert -> MAYA Q&A -> translate', async () => {
    // 1. Upload property registration assessment dataset
    const xlsxPath = path.join(SAMPLE_DIR, 'property_registration_assessment.xlsx');
    const uploadRes = await request(app)
      .post('/api/datasets/upload')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', xlsxPath);

    expect(uploadRes.status).toBe(201);
    const datasetId = uploadRes.body.dataset._id;
    createdDatasetIds.push(datasetId);
    expect(uploadRes.body.dataset.totalColumns).toBe(60);
    expect(uploadRes.body.dataset.totalRecords).toBe(62);

    // 2. Scan data quality
    const scanRes = await request(app)
      .post(`/api/scans/${datasetId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(scanRes.status).toBe(201);
    expect(scanRes.body.scanReport.duplicateRowCount).toBe(2);
    expect(scanRes.body.scanReport.issues.length).toBeGreaterThan(0);

    // 3. Apply approved duplicate removal to create v2 (preserving v1!)
    const dupIssue = scanRes.body.scanReport.issues.find(
      (i: { correctionAction?: string }) => i.correctionAction === 'remove_duplicate_rows'
    );
    expect(dupIssue).toBeDefined();
    const applyRes = await request(app)
      .post(`/api/scans/${scanRes.body.scanReport._id}/apply`)
      .set('Authorization', `Bearer ${token}`)
      .send({ approvedIssueIds: [dupIssue.issueId] });
    expect(applyRes.status).toBe(201);
    expect(applyRes.body.newVersion.versionNumber).toBe(2);
    expect(applyRes.body.newVersion.recordCount).toBe(60);

    // 4. Compute dynamic Overview Dashboard
    const dashRes = await request(app)
      .get(`/api/dashboards/${datasetId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.kpis.totalRecords).toBe(60);
    expect(dashRes.body.kpis.totalColumns).toBe(60);
    expect(dashRes.body.widgets.length).toBeGreaterThanOrEqual(5);

    // 5. Ask MAYA in Dataset Mode (live Gemini API grounded in backend computations!)
    const chatRes = await request(app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({
        question: 'How many columns are available and how many rows are in this dataset?',
        mode: 'dataset',
        datasetId,
        language: 'en',
      });
    expect(chatRes.status).toBe(200);
    expect(chatRes.body.assistantMessage.content).toContain('60');
    expect(chatRes.body.assistantMessage.mode).toBe('dataset');

    // 6. Ask MAYA in Global Knowledge Mode
    const globalRes = await request(app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({
        question: 'In one sentence, what is data completeness?',
        mode: 'global',
        language: 'en',
      });
    expect(globalRes.status).toBe(200);
    expect(globalRes.body.assistantMessage.mode).toBe('global');
    expect(globalRes.body.assistantMessage.content.length).toBeGreaterThan(10);

    // 7. Live Multilingual Translation (Tamil & Latin)
    const tamilRes = await request(app)
      .post('/api/assistant/translate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Your dataset has 60 active columns and 60 valid records.', targetLanguage: 'ta' });
    expect(tamilRes.status).toBe(200);
    expect(tamilRes.body.translatedText.length).toBeGreaterThan(5);

    const latinRes = await request(app)
      .post('/api/assistant/translate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'The dataset quality score is high.', targetLanguage: 'la' });
    expect(latinRes.status).toBe(200);
    expect(latinRes.body.translatedText.length).toBeGreaterThan(5);

    // 8. Export CSV
    const exportRes = await request(app)
      .post(`/api/datasets/${datasetId}/export`)
      .set('Authorization', `Bearer ${token}`)
      .send({ format: 'csv' });
    expect(exportRes.status).toBe(200);
    expect(exportRes.text).toContain('Agreement Type');
  }, 60000);

  it('executes Workflow A column-only synthetic data generation, validation, and saving', async () => {
    const templatePath = path.join(SAMPLE_DIR, 'column_only_template.csv');
    const analyzeRes = await request(app)
      .post('/api/generate/analyze-columns')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', templatePath);

    expect(analyzeRes.status).toBe(200);
    expect(analyzeRes.body.totalColumns).toBe(17);

    const genRes = await request(app)
      .post('/api/generate/column-only')
      .set('Authorization', `Bearer ${token}`)
      .send({
        columns: analyzeRes.body.columns,
        count: 10,
        mode: 'realistic',
        missingValuePolicy: 'none',
      });

    expect(genRes.status).toBe(201);
    expect(genRes.body.generatedCount).toBe(10);
    expect(genRes.body.records.length).toBe(10);

    // Save generated synthetic dataset to MongoDB Atlas
    const saveRes = await request(app)
      .post(`/api/generate/jobs/${genRes.body.jobId}/save`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        datasetName: 'Integration Test Synthetic Dataset',
        records: genRes.body.records.map((r: { data: Record<string, unknown> }) => r.data),
        columns: genRes.body.columns,
      });

    expect(saveRes.status).toBe(201);
    createdDatasetIds.push(saveRes.body.dataset._id);
    expect(saveRes.body.dataset.totalRecords).toBe(10);
    expect(saveRes.body.version.syntheticRecordCount).toBe(10);
  }, 60000);
});
