import mongoose, { Schema, Document, Types } from 'mongoose';

export type ColumnDataType =
  | 'string'
  | 'number'
  | 'currency'
  | 'date'
  | 'datetime'
  | 'email'
  | 'phone'
  | 'boolean'
  | 'category'
  | 'identifier';

export interface IColumnDefinition {
  fieldId: string;
  originalLabel: string;
  displayLabel: string;
  groupHeading?: string;
  sourceColumnIndex: number;
  dataType: ColumnDataType;
  required: boolean;
  nullable: boolean;
  uniqueValuesCount: number;
  missingCount: number;
  sampleValues: string[];
  allowedValues?: string[];
  isSensitive?: boolean;
  relationships?: string[];
  min?: number;
  max?: number;
  description?: string;
}

export interface IDatasetSchema extends Document {
  datasetId: Types.ObjectId;
  versionId?: Types.ObjectId;
  ownerId: Types.ObjectId;
  columns: IColumnDefinition[];
  ignoredColumns: Array<{ originalLabel: string; reason: string; sourceColumnIndex: number }>;
  headerRowIndices: number[];
  detectedRelationships: Array<{ sourceField: string; targetField: string; relationship: string }>;
  createdAt: Date;
  updatedAt: Date;
}

const ColumnDefinitionSchema = new Schema<IColumnDefinition>(
  {
    fieldId: { type: String, required: true },
    originalLabel: { type: String, required: true },
    displayLabel: { type: String, required: true },
    groupHeading: { type: String },
    sourceColumnIndex: { type: Number, required: true },
    dataType: {
      type: String,
      enum: ['string', 'number', 'currency', 'date', 'datetime', 'email', 'phone', 'boolean', 'category', 'identifier'],
      default: 'string',
    },
    required: { type: Boolean, default: false },
    nullable: { type: Boolean, default: true },
    uniqueValuesCount: { type: Number, default: 0 },
    missingCount: { type: Number, default: 0 },
    sampleValues: { type: [String], default: [] },
    allowedValues: { type: [String], default: [] },
    isSensitive: { type: Boolean, default: false },
    relationships: { type: [String], default: [] },
    min: { type: Number },
    max: { type: Number },
    description: { type: String },
  },
  { _id: false }
);

const DatasetSchemaModel = new Schema<IDatasetSchema>(
  {
    datasetId: { type: Schema.Types.ObjectId, ref: 'Dataset', required: true, index: true },
    versionId: { type: Schema.Types.ObjectId, ref: 'DatasetVersion', index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    columns: { type: [ColumnDefinitionSchema], default: [] },
    ignoredColumns: {
      type: [
        {
          originalLabel: String,
          reason: String,
          sourceColumnIndex: Number,
        },
      ],
      default: [],
    },
    headerRowIndices: { type: [Number], default: [0] },
    detectedRelationships: {
      type: [
        {
          sourceField: String,
          targetField: String,
          relationship: String,
        },
      ],
      default: [],
    },
  },
  { timestamps: true, collection: 'DatasetSchemas' }
);

export const DatasetSchema = mongoose.model<IDatasetSchema>('DatasetSchema', DatasetSchemaModel);
