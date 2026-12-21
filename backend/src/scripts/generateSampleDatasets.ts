import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as XLSX from 'xlsx';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SAMPLE_DIR = path.resolve(__dirname, '../../../sample-data');

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function generatePropertyRegistrationWorkbook() {
  ensureDir(SAMPLE_DIR);

  // Realistic multi-row header Excel file matching Section 14, including merged group headers,
  // duplicate column names (Name, Number, Email ID, Address across Owner/Tenant),
  // an empty column, and the explicit testing column "Amil Testing (Donot Consider This)"
  const groupRow = [
    'Lead & Agreement Info', '', '', '', '', '',
    'Owner Details', '', '', '', '',
    'Tenant Details', '', '', '', '',
    'Payment & Fee Structure', '', '', '', '', '', '', '', '', '', '', '', '',
    'Government & Appointment', '', '', '', '', '', '', '', '',
    'Biometrics & Approvals', '', '', '', '', '',
    'Registration & SRO Processing', '', '', '', '', '', '', '', '', '', '', '', '', '',
    'Testing', ''
  ];

  const headerRow = [
    'Timestamp',
    'Email Address',
    'Agreement Type',
    'Society Name',
    'Wing + Flat Number',
    'Visit Type',
    'Party Type',
    'Name',
    'Number',
    'Email ID',
    'Address',
    'Party Type',
    'Name',
    'Number',
    'Email ID',
    'Address',
    'Payment Type',
    'Owner Share',
    'Tenant Share',
    'Stamp Duty',
    'Registration Fees',
    'DHC',
    'Convenience Charges',
    'Witness Amount',
    'Extra Visit Amount',
    'Total Amount',
    'Amount Collected',
    'Payment Date',
    'Transaction No',
    'Pending Amount',
    'Payment Status',
    'Token Number',
    'Phone Number',
    'Total Stamp + Registration',
    'GRN No',
    'PRN',
    'Appointment Date',
    'Appointment City',
    'FRM Name',
    'Scheduled Appointment Date',
    'Scheduled Time Slot',
    'Landlord Bio Done',
    'Tenant Bio Done',
    'Witness Bio Done',
    'Approval Status',
    'Approval Date',
    'Status',
    'Submitted to SRO On',
    'Queried by SRO',
    'Registered On',
    'PI Status',
    'PI Completed On',
    'RA TAT',
    'PI TAT',
    'CRN',
    'Open Since',
    'RA Ageing',
    'PI Open Since',
    'PI Ageing',
    'Created Date',
    'Amil Testing (Donot Consider This)',
    '', // completely empty column
  ];

  const societies = [
    'Lodha Palava City',
    'Hiranandani Estate',
    'Prestige Shantiniketan',
    'Godrej Emerald',
    'Sobha Dream Acres',
    'Rustomjee Urbania',
    'Brigade Metropolis',
    'Kalpataru Sunrise',
  ];
  const agreementTypes = ['Leave & License', 'Residential Lease', 'Commercial Lease', 'Renewal Agreement'];
  const visitTypes = ['Regular Visit', 'Extra Visit', 'Doorstep Biometric'];
  const paymentTypes = ['UPI', 'NEFT', 'Bank Transfer', 'Online Portal'];
  const cities = ['Mumbai', 'Pune', 'Thane', 'Navi Mumbai', 'Bengaluru'];
  const frms = ['Aarav Deshmukh', 'Sneha Kulkarni', 'Rohan Joshi', 'Priya Nair', 'Vikram Mehta'];
  const slots = ['10:00 AM - 12:00 PM', '12:00 PM - 02:00 PM', '03:00 PM - 05:00 PM', '05:00 PM - 07:00 PM'];
  const approvalStatuses = ['Approved', 'Pending Review', 'Approved', 'Query Raised', 'Approved'];
  const statuses = ['Registered', 'Submitted to SRO', 'Biometric Pending', 'Registered', 'In Progress', 'Registered'];
  const piStatuses = ['Completed', 'Pending', 'Completed', 'In Review', 'Completed'];
  const firstNames = ['Rajesh', 'Meera', 'Suresh', 'Anita', 'Kiran', 'Deepak', 'Kavita', 'Nikhil', 'Pooja', 'Amit', 'Sunita', 'Varun'];
  const lastNames = ['Sharma', 'Patel', 'Iyer', 'Reddy', 'Joshi', 'Verma', 'Kulkarni', 'Gupta', 'Menon', 'Rao'];

  const rows: unknown[][] = [];

  for (let i = 0; i < 60; i++) {
    const dayOffset = (i * 2) % 150;
    const baseDate = new Date(2026, 4, 1 + dayOffset);
    const isoDate = (d: Date) => d.toISOString().split('T')[0];
    const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 86400000);

    const ownerName = `${firstNames[i % firstNames.length]} ${lastNames[(i * 3) % lastNames.length]}`;
    const tenantName = `${firstNames[(i + 5) % firstNames.length]} ${lastNames[(i * 7 + 2) % lastNames.length]}`;
    const society = societies[i % societies.length];
    const agreement = agreementTypes[i % agreementTypes.length];
    const visit = visitTypes[i % visitTypes.length];
    const city = cities[i % cities.length];
    const frm = frms[i % frms.length];
    const slot = slots[i % slots.length];
    const approval = approvalStatuses[i % approvalStatuses.length];
    const status = statuses[i % statuses.length];
    const piStatus = piStatuses[i % piStatuses.length];

    const stampDuty = 1500 + (i % 7) * 500;
    const regFees = 1000;
    const dhc = 300;
    const convenience = 750 + (i % 3) * 250;
    const witnessAmt = i % 4 === 0 ? 500 : 0;
    const extraVisitAmt = visit === 'Extra Visit' ? 600 : 0;
    const totalAmount = stampDuty + regFees + dhc + convenience + witnessAmt + extraVisitAmt;
    const ownerShare = Math.round(totalAmount * 0.5);
    const tenantShare = totalAmount - ownerShare;

    // Introduce realistic data quality issues for scanner demonstration:
    // - some missing values
    // - some inconsistent category casing
    // - a couple of payment mismatches
    // - a couple of invalid emails/phones
    // - 2 duplicate rows at the end
    const isPaid = i % 5 !== 0;
    const amountCollected = isPaid ? totalAmount : Math.round(totalAmount * 0.6);
    let pendingAmount = totalAmount - amountCollected;
    let paymentStatus = pendingAmount === 0 ? 'Paid' : 'Partial';

    if (i === 7 || i === 23) {
      pendingAmount = 500; // Deliberate payment mismatch for scanner detection
      paymentStatus = 'Paid'; // Suspicious relationship: Paid with pending > 0
    }
    if (i === 12) {
      paymentStatus = 'paid'; // Inconsistent casing
    }
    if (i === 18) {
      paymentStatus = 'PARTIAL'; // Inconsistent casing
    }

    const totalStampReg = i === 15 ? stampDuty + regFees + 250 : stampDuty + regFees;
    const ownerEmail = i === 9 ? 'invalid-email-format' : `owner.${i + 1}@example-demo.test`;
    const tenantEmail = i % 11 === 0 ? '' : `tenant.${i + 1}@example-demo.test`;
    const ownerPhone = i === 14 ? '12345' : `+9198201${String(10000 + i).slice(-5)}`;
    const tenantPhone = `+9198332${String(20000 + i).slice(-5)}`;

    const apptDate = addDays(baseDate, 3);
    const approvalDate = approval === 'Approved' ? addDays(apptDate, 2) : null;
    const submittedOn = status === 'Registered' || status === 'Submitted to SRO' ? addDays(apptDate, 3) : null;
    const registeredOn = status === 'Registered' ? addDays(apptDate, 5) : null;
    const piCompletedOn = piStatus === 'Completed' ? addDays(apptDate, 6) : null;
    const raTat = status === 'Registered' ? 3 + (i % 6) : 6 + (i % 8);
    const piTat = piStatus === 'Completed' ? 2 + (i % 5) : 5 + (i % 7);

    const row = [
      `${isoDate(baseDate)} 10:${String(10 + (i % 45)).padStart(2, '0')}:00`,
      `ops.intake${(i % 4) + 1}@example-demo.test`,
      agreement,
      society,
      `${String.fromCharCode(65 + (i % 5))}-${101 + i * 3}`,
      visit,
      'Owner',
      ownerName,
      ownerPhone,
      ownerEmail,
      `Flat ${101 + i * 3}, ${society}, ${city}`,
      'Tenant',
      tenantName,
      tenantPhone,
      tenantEmail,
      i % 9 === 0 ? '' : `Sector ${(i % 12) + 1}, ${city}`,
      paymentTypes[i % paymentTypes.length],
      ownerShare,
      tenantShare,
      stampDuty,
      regFees,
      dhc,
      convenience,
      witnessAmt,
      extraVisitAmt,
      totalAmount,
      amountCollected,
      isoDate(addDays(baseDate, 1)),
      `TXN-DEMO-${2026000 + i}`,
      pendingAmount,
      paymentStatus,
      `TKN-${10000 + i}`,
      ownerPhone,
      totalStampReg,
      `GRN-DEMO-${50000 + i}`,
      `PRN-DEMO-${70000 + i}`,
      isoDate(apptDate),
      city,
      frm,
      isoDate(apptDate),
      slot,
      i % 6 === 0 ? 'No' : 'Yes',
      i % 5 === 0 ? 'No' : 'Yes',
      i % 4 === 0 ? 'No' : 'Yes',
      approval,
      approvalDate ? isoDate(approvalDate) : '',
      status,
      submittedOn ? isoDate(submittedOn) : '',
      i % 10 === 0 ? 'Yes' : 'No',
      registeredOn ? isoDate(registeredOn) : '',
      piStatus,
      piCompletedOn ? isoDate(piCompletedOn) : '',
      raTat,
      piTat,
      `CRN-DEMO-${90000 + i}`,
      isoDate(baseDate),
      status === 'Registered' ? 0 : 4 + (i % 12),
      isoDate(addDays(baseDate, 2)),
      piStatus === 'Completed' ? 0 : 3 + (i % 10),
      isoDate(baseDate),
      'DO_NOT_USE_TEST_DATA',
      '',
    ];

    rows.push(row);
  }

  // Add 2 exact duplicate rows for duplicate scanning verification
  rows.push([...rows[2]]);
  rows.push([...rows[5]]);

  const aoa = [groupRow, headerRow, ...rows];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: 0, c: 6 }, e: { r: 0, c: 10 } },
    { s: { r: 0, c: 11 }, e: { r: 0, c: 15 } },
    { s: { r: 0, c: 16 }, e: { r: 0, c: 30 } },
    { s: { r: 0, c: 31 }, e: { r: 0, c: 40 } },
    { s: { r: 0, c: 41 }, e: { r: 0, c: 45 } },
    { s: { r: 0, c: 46 }, e: { r: 0, c: 59 } },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Property Registrations');

  const xlsxPath = path.join(SAMPLE_DIR, 'property_registration_assessment.xlsx');
  XLSX.writeFile(wb, xlsxPath);

  // Also write CSV version (single header row)
  const csvHeaders = headerRow.filter((h, idx) => idx < headerRow.length - 2);
  const csvLines = [
    csvHeaders.map((h) => `"${h}"`).join(','),
    ...rows.map((r) =>
      r
        .slice(0, csvHeaders.length)
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    ),
  ];
  fs.writeFileSync(path.join(SAMPLE_DIR, 'property_registration_assessment.csv'), csvLines.join('\n'), 'utf-8');

  // Column-only template CSV from Section 7
  const templateCols = [
    'Timestamp',
    'Email Address',
    'Agreement Type',
    'Society Name',
    'Wing + Flat Number',
    'Visit Type',
    'Party Type',
    'Name',
    'Number',
    'Email ID',
    'Address',
    'Payment Type',
    'Stamp Duty',
    'Registration Fees',
    'Total Amount',
    'Payment Status',
    'Registration Status',
  ];
  fs.writeFileSync(path.join(SAMPLE_DIR, 'column_only_template.csv'), templateCols.join(',') + '\n', 'utf-8');

  console.log('[MAYA] Sample datasets generated in:', SAMPLE_DIR);
}

generatePropertyRegistrationWorkbook();
