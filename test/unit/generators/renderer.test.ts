import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderEnum, renderModel, prefixNamespace } from '../../../src/generators/renderer.js';

describe('Renderer', () => {
  describe('renderEnum', () => {
    it('generates TypeSpec enum definition', () => {
      const enumDef = {
        name: 'status',
        className: 'Status',
        values: ['draft', 'published']
      };
      const expected = `enum Status {
  DRAFT: "draft";
  PUBLISHED: "published";
}`;
      assert.equal(renderEnum(enumDef), expected);
    });

    it('skips invalid member names', () => {
      const enumDef = {
        name: 'status',
        className: 'Status',
        values: ['valid', '']
      };
      const expected = `enum Status {
  VALID: "valid";
}`;
      assert.equal(renderEnum(enumDef), expected);
    });
  });

  describe('renderModel', () => {
    it('generates TypeSpec model definition', () => {
      const tableDef = {
        name: 'users',
        className: 'Users',
        columns: [
          { name: 'name', type: 'string', options: { null: false } },
          { name: 'age', type: 'integer', options: {} }
        ]
      };
      const expected = `model Users {
  name: string;
  age?: int32;
}`;
      assert.equal(renderModel(tableDef), expected);
    });

    it('adds decorators for default values', () => {
      const tableDef = {
        name: 'users',
        className: 'Users',
        columns: [
          { name: 'active', type: 'boolean', options: { default: true, null: false } }
        ]
      };
      const expected = `model Users {
  @doc("default: true")
  active: boolean;
}`;
      assert.equal(renderModel(tableDef), expected);
    });

    it('adds decorators for limit', () => {
      const tableDef = {
        name: 'users',
        className: 'Users',
        columns: [
          { name: 'bio', type: 'text', options: { limit: 255 } }
        ]
      };
      const expected = `model Users {
  @doc("limit: 255")
  bio?: string;
}`;
      assert.equal(renderModel(tableDef), expected);
    });

    it('handles snake_case column names', () => {
      const tableDef = {
        name: 'users',
        className: 'Users',
        columns: [
          { name: 'firstName', type: 'string', options: {} }
        ]
      };
      const expected = `model Users {
  first_name?: string;
}`;
      assert.equal(renderModel(tableDef), expected);
    });
  });

  describe('prefixNamespace', () => {
    it('wraps content in namespace block', () => {
      const content = 'model User {}';
      const expected = `namespace MyApp;

model User {}
`;
      assert.equal(prefixNamespace(content, 'MyApp'), expected);
    });

    it('returns content as is if namespace is undefined', () => {
      const content = 'model User {}';
      assert.equal(prefixNamespace(content), 'model User {}\n');
    });
  });
});
