import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatAccountsTable, parseArgs, parseBulkGetUsers } from './list-registered-users.mjs';

describe('parseArgs', () => {
    it('defaults to remote production AUTH_KV', () => {
        const opts = parseArgs([]);
        assert.equal(opts.local, false);
        assert.equal(opts.json, false);
        assert.equal(opts.help, false);
    });

    it('accepts --local and --json', () => {
        const opts = parseArgs(['--local', '--json']);
        assert.equal(opts.local, true);
        assert.equal(opts.json, true);
    });
});

describe('parseBulkGetUsers', () => {
    it('parses wrangler bulk-get string values and sorts by createdAt', () => {
        const users = parseBulkGetUsers({
            'auth:user:b': JSON.stringify({
                id: 'b',
                email: 'later@example.com',
                emailVerifiedAt: 200,
                createdAt: 200,
                displayName: 'Later',
                newsletterOptInAt: null
            }),
            'auth:user:a': JSON.stringify({
                id: 'a',
                email: 'early@example.com',
                emailVerifiedAt: null,
                createdAt: 100,
                displayName: null,
                newsletterOptInAt: 150
            })
        });

        assert.equal(users.length, 2);
        assert.equal(users[0].email, 'early@example.com');
        assert.equal(users[0].verified, false);
        assert.equal(users[0].newsletter, true);
        assert.equal(users[1].email, 'later@example.com');
        assert.equal(users[1].displayName, 'Later');
        assert.equal(users[1].verified, true);
    });
});

describe('formatAccountsTable', () => {
    it('prints a count and one row per account', () => {
        const text = formatAccountsTable([
            {
                id: 'a',
                email: 'early@example.com',
                displayName: null,
                verified: false,
                newsletter: true,
                createdAt: 100
            }
        ]);

        assert.match(text, /1 registered account/);
        assert.match(text, /early@example.com/);
        assert.match(text, /unverified/);
        assert.match(text, /yes/);
    });
});
