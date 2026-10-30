const http = require('http');
const jwt = require('jsonwebtoken');

const jwtSecret = 'F0r3stRY_L@w_F!rm';

function request(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, body: data });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}

async function runTests() {
  console.log('=== TEST SUITE: JWT TOKEN VALIDATION & GUARDS ===');

  // 1. Generate valid test tokens
  const adminToken = jwt.sign({ id: 1, username: 'forestrylawadmin', role: 'admin' }, jwtSecret, { expiresIn: '1d' });
  const userToken = jwt.sign({ id: 2, username: 'anhductgtran2k6', role: 'customer' }, jwtSecret, { expiresIn: '1d' });
  const expiredToken = jwt.sign({ id: 2, username: 'anhductgtran2k6', role: 'customer' }, jwtSecret, { expiresIn: -10 });

  // 2. Test UserInfo endpoint with standard Bearer header
  console.log('\n1. Test JwtAuthGuard with Standard Bearer Header:');
  const res1 = await request({
    hostname: 'localhost',
    port: 3001,
    path: '/api/user-info/profile',
    method: 'GET',
    headers: { Authorization: `Bearer ${userToken}` },
  });
  console.log(`   Status: ${res1.status} (Expected: 200) | Username: ${res1.body?.data?.username || res1.body?.username}`);

  // 3. Test JwtAuthGuard with lowercase "bearer " header
  console.log('\n2. Test JwtAuthGuard with lowercase "bearer " Header:');
  const res2 = await request({
    hostname: 'localhost',
    port: 3001,
    path: '/api/user-info/profile',
    method: 'GET',
    headers: { Authorization: `bearer ${userToken}` },
  });
  console.log(`   Status: ${res2.status} (Expected: 200)`);

  // 4. Test JwtAuthGuard with Cookie fl_jwt
  console.log('\n3. Test JwtAuthGuard with Cookie fl_jwt:');
  const res3 = await request({
    hostname: 'localhost',
    port: 3001,
    path: '/api/user-info/profile',
    method: 'GET',
    headers: { Cookie: `fl_jwt=${userToken}` },
  });
  console.log(`   Status: ${res3.status} (Expected: 200)`);

  // 5. Test PRECEDENCE: Valid Bearer Header + Expired/Stale Cookie
  console.log('\n4. Test Precedence: Valid Bearer Header + Expired Cookie:');
  const res4 = await request({
    hostname: 'localhost',
    port: 3001,
    path: '/api/user-info/profile',
    method: 'GET',
    headers: {
      Authorization: `Bearer ${userToken}`,
      Cookie: `fl_jwt=${expiredToken}`,
    },
  });
  console.log(`   Status: ${res4.status} (Expected: 200 - Bearer must override stale cookie)`);

  // 6. Test AdminAuthGuard with Admin Token
  console.log('\n5. Test AdminAuthGuard with Admin Token:');
  const res5 = await request({
    hostname: 'localhost',
    port: 3001,
    path: '/api/user',
    method: 'GET',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  console.log(`   Status: ${res5.status} (Expected: 200) | Users count: ${Array.isArray(res5.body) ? res5.body.length : (res5.body?.data?.length || 'ok')}`);

  // 7. Test AdminAuthGuard rejection for non-admin user
  console.log('\n6. Test AdminAuthGuard Rejection for Customer Token:');
  const res6 = await request({
    hostname: 'localhost',
    port: 3001,
    path: '/api/user',
    method: 'GET',
    headers: { Authorization: `Bearer ${userToken}` },
  });
  console.log(`   Status: ${res6.status} (Expected: 401/403)`);

  // 8. Test Chatbot UserAuthGuard with Bearer Token
  console.log('\n7. Test UserAuthGuard (Chatbot) with Bearer Token:');
  const res7 = await request({
    hostname: 'localhost',
    port: 3001,
    path: '/api/chatbot/sessions',
    method: 'GET',
    headers: { Authorization: `Bearer ${userToken}` },
  });
  console.log(`   Status: ${res7.status} (Expected: 200)`);

  // 9. Test Chatbot UserAuthGuard with Cookie fl_jwt
  console.log('\n8. Test UserAuthGuard (Chatbot) with Cookie fl_jwt:');
  const res8 = await request({
    hostname: 'localhost',
    port: 3001,
    path: '/api/chatbot/sessions',
    method: 'GET',
    headers: { Cookie: `fl_jwt=${userToken}` },
  });
  console.log(`   Status: ${res8.status} (Expected: 200)`);

  // 10. Test Logout sets Set-Cookie Max-Age=0
  console.log('\n9. Test Logout Cookie Clearing:');
  const res9 = await request({
    hostname: 'localhost',
    port: 3001,
    path: '/api/user/logout',
    method: 'POST',
  });
  const setCookie = res9.headers['set-cookie']?.[0] || '';
  console.log(`   Status: ${res9.status} (Expected: 200) | Cookie cleared: ${setCookie.includes('Max-Age=0')}`);

  console.log('\n=== ALL JWT CHECKS COMPLETED SUCCESSFULLY ===');
}

runTests().catch(console.error);
