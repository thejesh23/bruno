const { describe, it, expect, beforeEach, afterEach } = require('@jest/globals');
const fs = require('fs');
const path = require('path');
const { runCollection } = require('./helpers/run-cli');
const { startLocalServer } = require('./helpers/local-server');
const { createTmpDir, removeTmpDir } = require('./helpers/tmp-dir');

const buildRequest = ({ name, seq, url, cookieHeader }) => `meta {
  name: ${name}
  type: http
  seq: ${seq}
}

get {
  url: ${url}
  body: none
  auth: none
}

headers {
  Cookie: ${cookieHeader}
}
`;

describe('CLI run — a request\'s own Cookie header alongside the cookie jar', () => {
  let server;
  let tmpDir;
  let receivedCookies;

  beforeEach(async () => {
    receivedCookies = {};
    server = await startLocalServer((req, res) => {
      receivedCookies[req.url] = req.headers.cookie;
      res.writeHead(200, req.url === '/login' ? { 'Set-Cookie': ['sid=from-server', 'lang=en'] } : {});
      res.end();
    });

    tmpDir = createTmpDir('cookie-header');
    fs.writeFileSync(
      path.join(tmpDir, 'bruno.json'),
      JSON.stringify({ version: '1', name: 'cookie-header', type: 'collection' })
    );
    fs.writeFileSync(
      path.join(tmpDir, 'login.bru'),
      buildRequest({ name: 'login', seq: 1, url: `${server.baseUrl}/login`, cookieHeader: 'debug=1' })
    );
    fs.writeFileSync(
      path.join(tmpDir, 'profile.bru'),
      buildRequest({ name: 'profile', seq: 2, url: `${server.baseUrl}/profile`, cookieHeader: 'debug=1; lang=fr' })
    );
  });

  afterEach(async () => {
    await server.close();
    removeTmpDir(tmpDir);
  });

  it('sends both, and the jar wins when they share a cookie name', async () => {
    await runCollection(tmpDir, ['run']);

    expect(receivedCookies['/login']).toBe('debug=1');
    expect(receivedCookies['/profile'].split('; ').sort()).toEqual(['debug=1', 'lang=en', 'sid=from-server']);
  });
});
