import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractIdentifierName,
  literalFromNode,
  arrayFromNode,
  argumentsFromCall,
  optionsFromNode
} from '../../../../src/parsers/ast/extractors.js';

describe('AST Extractors', () => {
  describe('extractIdentifierName', () => {
    it('extracts name from string', () => {
      assert.equal(extractIdentifierName('foo'), 'foo');
    });

    it('extracts name from simple object', () => {
      assert.equal(extractIdentifierName({ name: 'foo' }), 'foo');
      assert.equal(extractIdentifierName({ value: 'foo' }), 'foo');
    });

    it('extracts name from nested structures', () => {
      assert.equal(extractIdentifierName({ name: { value: 'foo' } }), 'foo');
      assert.equal(extractIdentifierName({ id: { name: 'foo' } }), 'foo');
      assert.equal(extractIdentifierName({ id: { value: 'foo' } }), 'foo');
    });

    it('returns undefined for invalid inputs', () => {
      assert.equal(extractIdentifierName(null), undefined);
      assert.equal(extractIdentifierName({}), undefined);
    });
  });

  describe('literalFromNode', () => {
    it('extracts primitives', () => {
      assert.equal(literalFromNode('foo', ''), 'foo');
      assert.equal(literalFromNode(123, ''), 123);
      assert.equal(literalFromNode(true, ''), true);
    });

    it('extracts from value property', () => {
      assert.equal(literalFromNode({ value: 'foo' }, ''), 'foo');
      assert.equal(literalFromNode({ value: 123 }, ''), 123);
    });

    it('extracts from parts (concatenation)', () => {
      const node = { parts: ['foo', 'bar'] };
      assert.equal(literalFromNode(node, ''), 'foobar');
    });

    it('extracts from elements (array)', () => {
      const node = { elements: ['foo', 'bar'] };
      assert.deepEqual(literalFromNode(node, ''), ['foo', 'bar']);
    });

    it('extracts from source location', () => {
      const source = 'create_table "users"';
      const node = { location: { startOffset: 13, endOffset: 20 } };
      assert.equal(literalFromNode(node, source), 'users');
    });

    it('handles symbols from source', () => {
      const source = ':active';
      const node = { location: { startOffset: 0, endOffset: 7 } };
      assert.equal(literalFromNode(node, source), 'active');
    });
  });

  describe('arrayFromNode', () => {
    it('extracts array elements', () => {
      const node = { elements: ['foo', 'bar'] };
      assert.deepEqual(arrayFromNode(node, ''), ['foo', 'bar']);
    });

    it('handles alternative property names', () => {
      assert.deepEqual(arrayFromNode({ args: ['a'] }, ''), ['a']);
      assert.deepEqual(arrayFromNode({ arguments: ['b'] }, ''), ['b']);
      assert.deepEqual(arrayFromNode({ items: ['c'] }, ''), ['c']);
    });

    it('filters non-string values', () => {
      const node = { elements: ['foo', 123, 'bar'] };
      assert.deepEqual(arrayFromNode(node, ''), ['foo', 'bar']);
    });
  });

  describe('argumentsFromCall', () => {
    it('extracts arguments list', () => {
      const node = { arguments: ['arg1', 'arg2'] };
      assert.deepEqual(argumentsFromCall(node), ['arg1', 'arg2']);
    });

    it('handles nested arguments structure', () => {
      const node = { arguments: { arguments: ['arg1'] } };
      assert.deepEqual(argumentsFromCall(node), ['arg1']);
    });
  });

  describe('optionsFromNode', () => {
    it('extracts options from hash pairs', () => {
      const node = {
        elements: [
          { key: 'null', value: false },
          { key: 'default', value: 0 }
        ]
      };
      assert.deepEqual(optionsFromNode(node, ''), { null: false, default: 0 });
    });

    it('handles tuple pairs', () => {
      const node = {
        elements: [
          ['null', false],
          ['default', 0]
        ]
      };
      assert.deepEqual(optionsFromNode(node, ''), { null: false, default: 0 });
    });

    it('ignores empty keys', () => {
      const node = {
        elements: [
          { key: '', value: 'val' }
        ]
      };
      assert.deepEqual(optionsFromNode(node, ''), {});
    });
  });
});
