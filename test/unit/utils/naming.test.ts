import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { classifyTableName, snakeCase, normalizeEnumMemberName } from '../../../src/utils/naming.js';

describe('Naming Utilities', () => {
  describe('classifyTableName', () => {
    it('converts snake_case to PascalCase', () => {
      assert.equal(classifyTableName('user_accounts'), 'UserAccounts');
      assert.equal(classifyTableName('users'), 'Users');
    });

    it('handles space separated strings', () => {
      assert.equal(classifyTableName('user accounts'), 'UserAccounts');
    });

    it('handles mixed separators', () => {
      assert.equal(classifyTableName('user_accounts profile'), 'UserAccountsProfile');
    });

    it('returns "Model" for invalid inputs', () => {
      assert.equal(classifyTableName(null), 'Model');
      assert.equal(classifyTableName(undefined), 'Model');
      assert.equal(classifyTableName(123), 'Model');
    });
  });

  describe('snakeCase', () => {
    it('converts PascalCase to snake_case', () => {
      assert.equal(snakeCase('UserAccount'), 'user_account');
    });

    it('converts camelCase to snake_case', () => {
      assert.equal(snakeCase('userAccount'), 'user_account');
    });

    it('handles simple strings', () => {
      assert.equal(snakeCase('User'), 'user');
    });
  });

  describe('normalizeEnumMemberName', () => {
    it('converts to uppercase', () => {
      assert.equal(normalizeEnumMemberName('draft'), 'DRAFT');
    });

    it('replaces non-alphanumeric characters with underscores', () => {
      assert.equal(normalizeEnumMemberName('foo-bar'), 'FOO_BAR');
      assert.equal(normalizeEnumMemberName('foo.bar'), 'FOO_BAR');
    });

    it('trims underscores from ends', () => {
      assert.equal(normalizeEnumMemberName('_draft_'), 'DRAFT');
    });

    it('collapses multiple underscores', () => {
      assert.equal(normalizeEnumMemberName('foo__bar'), 'FOO_BAR');
    });

    it('prefixes numbers with underscore', () => {
      assert.equal(normalizeEnumMemberName('1st_place'), '_1ST_PLACE');
    });

    it('returns undefined for empty or invalid inputs', () => {
      assert.equal(normalizeEnumMemberName(''), undefined);
      assert.equal(normalizeEnumMemberName('___'), undefined);
    });
  });
});
