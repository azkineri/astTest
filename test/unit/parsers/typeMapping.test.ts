import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { inferTypespecType } from '../../../src/parsers/typeMapping.js';

describe('Type Mapping', () => {
  describe('inferTypespecType', () => {
    it('maps basic Rails types to TypeSpec types', () => {
      assert.equal(inferTypespecType({ name: 'col', type: 'string', options: {} }), 'string');
      assert.equal(inferTypespecType({ name: 'col', type: 'integer', options: {} }), 'int32');
      assert.equal(inferTypespecType({ name: 'col', type: 'datetime', options: {} }), 'utcDateTime');
      assert.equal(inferTypespecType({ name: 'col', type: 'boolean', options: {} }), 'boolean');
      assert.equal(inferTypespecType({ name: 'col', type: 'jsonb', options: {} }), 'Record<string, unknown>');
    });

    it('handles enum types', () => {
      const column = {
        name: 'status',
        type: 'enum',
        options: {},
        enumName: 'Status'
      };
      assert.equal(inferTypespecType(column), 'Status');
    });

    it('fallbacks to string for enum without enumName', () => {
      const column = {
        name: 'status',
        type: 'enum',
        options: {}
      };
      assert.equal(inferTypespecType(column), 'string');
    });

    it('handles references/belongs_to', () => {
      assert.equal(inferTypespecType({ name: 'user', type: 'references', options: {} }), 'int64');
      assert.equal(inferTypespecType({ name: 'user', type: 'belongs_to', options: {} }), 'int64');
      assert.equal(inferTypespecType({ name: 'user', type: 'foreign_key', options: {} }), 'int64');
    });

    it('handles polymorphic references', () => {
      const column = {
        name: 'imageable',
        type: 'references',
        options: { polymorphic: true }
      };
      assert.equal(inferTypespecType(column), 'unknown');
    });

    it('returns unknown for unmapped types', () => {
      assert.equal(inferTypespecType({ name: 'col', type: 'inet', options: {} }), 'unknown');
    });

    it('is case insensitive for type names', () => {
      assert.equal(inferTypespecType({ name: 'col', type: 'STRING', options: {} }), 'string');
    });
  });
});
