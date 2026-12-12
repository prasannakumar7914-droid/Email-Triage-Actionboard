/**
 * End-to-end automated test suite covering all 15 mandatory hackathon evaluation scenarios:
 * 1. Refund classification
 * 2. Bug report classification
 * 3. General inquiry classification
 * 4. Spam detection
 * 5. Sentiment detection (decoupled from urgency)
 * 6. Urgency scoring
 * 7. Structured information extraction (without inventing missing fields)
 * 8. Context-aware follow-up email identification (differently worded)
 * 9. Duplicate ticket prevention & unrelated same-sender protection
 * 10. SLA deadline calculation
 * 11. SLA auto-escalation
 * 12. Ticket status updates & persistence
 * 13. Bulk CSV upload
 * 14. Bulk JSON upload
 * 15. Sample inbox idempotency & live statistics
 */
import assert from 'node:assert/strict';
import { getDb } from '../server/db.ts';
import { classifyEmail } from '../server/nlp/classifier.ts';
import { extractEmailDetails } from '../server/nlp/extractor.ts';
import {
  detectCrossCustomerClusters,
  getTicketDetail,
  processBulkUpload,
  processIncomingEmail,
} from '../server/nlp/pipeline.ts';
import { buildSampleInboxEmails } from '../server/nlp/sampleDataset.ts';
import { analyzeSentiment } from '../server/nlp/sentiment.ts';
import { syncSlaStatuses } from '../server/nlp/slaEngine.ts';
import { scoreUrgency } from '../server/nlp/urgency.ts';

let passed = 0;
function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

// 1. Refund classification (including unseen phrasing)
test('1. Classifies refund requests accurately', () => {
  const res = classifyEmail(
    'Payment Issue',
    'My money was deducted from my bank account but my order was cancelled.'
  );
  assert.equal(res.category, 'REFUND REQUEST');
  assert.ok(res.confidence >= 60, `Expected confidence >= 60, got ${res.confidence}`);
});

// 2. Bug report classification
test('2. Classifies bug reports accurately', () => {
  const res = classifyEmail('Login Problem', 'Application crashes whenever I log in.');
  assert.equal(res.category, 'BUG REPORT');
  assert.ok(res.confidence >= 60);
});

// 3. General inquiry classification
test('3. Classifies general inquiries accurately', () => {
  const res = classifyEmail('Question', 'What are your working hours and office address?');
  assert.equal(res.category, 'GENERAL INQUIRY');
  assert.ok(res.confidence >= 60);
});

// 4. Spam detection
test('4. Detects spam accurately', () => {
  const res = classifyEmail(
    'Winner Notice!!!',
    'Congratulations! You won a free prize. Click here immediately to claim your lottery reward!'
  );
  assert.equal(res.category, 'SPAM');
  assert.ok(res.confidence >= 70);
});

// 5. Sentiment detection (decoupled from urgency)
test('5. Detects Positive, Negative, and Neutral sentiments without confusing negative with critical', () => {
  assert.equal(analyzeSentiment('Feedback', 'I love your service and helpful team.').sentiment, 'Positive');
  assert.equal(analyzeSentiment('Unhappy', 'I am extremely disappointed with this.').sentiment, 'Negative');
  assert.equal(analyzeSentiment('Address', 'Please provide your office address.').sentiment, 'Neutral');

  // Negative sentiment on a routine inquiry should NOT become CRITICAL urgency
  const urg = scoreUrgency({
    subject: 'Office timings',
    body: 'I am disappointed that your office address is hard to find. What are your office timings?',
    category: 'GENERAL INQUIRY',
    sentiment: 'Negative',
  });
  assert.notEqual(urg.urgency, 'CRITICAL');
});

// 6. Urgency scoring
test('6. Scores Critical, High, Medium, and Low urgency accurately', () => {
  const crit = scoreUrgency({
    subject: 'Outage',
    body: 'Your entire website is down for all users.',
    category: 'BUG REPORT',
    sentiment: 'Negative',
  });
  assert.equal(crit.urgency, 'CRITICAL');

  const high = scoreUrgency({
    subject: 'Billing',
    body: 'My payment was deducted twice.',
    category: 'REFUND REQUEST',
    sentiment: 'Negative',
  });
  assert.equal(high.urgency, 'HIGH');

  const med = scoreUrgency({
    subject: 'Shipping',
    body: 'My delivery is delayed by two days.',
    category: 'GENERAL INQUIRY',
    sentiment: 'Neutral',
  });
  assert.equal(med.urgency, 'MEDIUM');

  const low = scoreUrgency({
    subject: 'Timings',
    body: 'What are your office timings?',
    category: 'GENERAL INQUIRY',
    sentiment: 'Neutral',
  });
  assert.equal(low.urgency, 'LOW');
});

// 7. Information extraction
test('7. Extracts structured fields and uses "Not Provided" when absent', () => {
  const ext = extractEmailDetails({
    senderName: '',
    senderEmail: 'rahul@example.com',
    subject: 'Damaged Laptop',
    body: 'Hello, I am Rahul. My order ID is ORD12345. I purchased a laptop, but it arrived damaged. Please arrange a replacement.',
    receivedAt: new Date().toISOString(),
    category: 'REFUND REQUEST',
  });
  assert.equal(ext.customerName, 'Rahul');
  assert.equal(ext.orderId, 'ORD12345');
  assert.equal(ext.accountId, 'Not Provided');
  assert.equal(ext.requestedAction, 'Replacement');
  assert.ok(ext.issueSummary.toLowerCase().includes('damaged'));
});

// 8 & 9. Context-aware follow-up threading, duplicate prevention, AND unrelated same-sender protection
test('8 & 9. Merges differently worded follow-ups into one ticket while keeping unrelated issues separate', () => {
  const db = getDb(':memory:');
  const baseMs = Date.now() - 3 * 3600 * 1000;

  const e1 = processIncomingEmail(db, {
    senderName: 'Rahul',
    senderEmail: 'rahul.demo@example.com',
    subject: 'Refund Request',
    body: 'My payment was deducted but my order was cancelled. Order ID ORD90011.',
    receivedAt: new Date(baseMs).toISOString(),
  });
  assert.equal(e1.action, 'CREATED_TICKET');
  assert.equal(e1.duplicatePrevented, false);

  const e2 = processIncomingEmail(db, {
    senderName: 'Rahul',
    senderEmail: 'rahul.demo@example.com',
    subject: 'Following Up',
    body: 'I am still waiting for my refund.',
    receivedAt: new Date(baseMs + 3600 * 1000).toISOString(),
  });
  assert.equal(e2.action, 'MERGED_INTO_TICKET');
  assert.equal(e2.duplicatePrevented, true);
  assert.equal(e2.ticket.id, e1.ticket.id);

  const e3 = processIncomingEmail(db, {
    senderName: 'Rahul',
    senderEmail: 'rahul.demo@example.com',
    subject: 'Urgent Help',
    body: 'Please resolve my previous complaint.',
    receivedAt: new Date(baseMs + 2 * 3600 * 1000).toISOString(),
  });
  assert.equal(e3.action, 'MERGED_INTO_TICKET');
  assert.equal(e3.duplicatePrevented, true);
  assert.equal(e3.ticket.id, e1.ticket.id);
  assert.equal(e3.ticket.emailCount, 3);
  assert.equal(e3.ticket.duplicateCount, 2);

  // Unrelated technical bug from the SAME sender must create a distinct ticket!
  const unrelated = processIncomingEmail(db, {
    senderName: 'Rahul',
    senderEmail: 'rahul.demo@example.com',
    subject: 'Mobile App Crashes Whenever I Log In',
    body: 'Separately, your Android app crashes with Error 500 whenever I log in using Account ID ACC-7781.',
    receivedAt: new Date(baseMs + 2.5 * 3600 * 1000).toISOString(),
  });
  assert.notEqual(unrelated.ticket.id, e1.ticket.id);
  assert.equal(unrelated.duplicatePrevented, false);
  db.close();
});

// 10 & 11. SLA deadline calculation & automatic escalation
test('10 & 11. Calculates real SLA deadlines and auto-escalates overdue tickets', () => {
  const db = getDb(':memory:');
  const fiveHoursAgo = new Date(Date.now() - 5 * 3600 * 1000).toISOString();

  const res = processIncomingEmail(db, {
    senderName: 'Ops Lead',
    senderEmail: 'ops@acme.com',
    subject: 'Production Outage',
    body: 'Your entire website is down with HTTP 503 errors for all users.',
    receivedAt: fiveHoursAgo,
  });

  // Critical Bug SLA is 4 hours; 5 hours elapsed => Overdue + Escalated!
  assert.equal(res.ticket.slaHours, 4);
  assert.equal(res.ticket.slaStatus, 'Overdue');
  assert.equal(res.ticket.isEscalated, true);

  const detail = getTicketDetail(db, res.ticket.id);
  assert.ok(detail.history.some((h) => h.eventType === 'SLA_ESCALATED'));
  db.close();
});

// 12. Ticket status updates
test('12. Persists ticket workflow status transitions and stops SLA clock on RESOLVED', () => {
  const db = getDb(':memory:');
  const res = processIncomingEmail(db, {
    senderName: 'Priya',
    senderEmail: 'priya@example.com',
    subject: 'Working hours?',
    body: 'Could you please share your office working hours?',
  });
  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE tickets SET status = 'RESOLVED', sla_status = 'Resolved', resolved_at = ? WHERE id = ?`
  ).run(nowIso, res.ticket.id);

  syncSlaStatuses(db);
  const detail = getTicketDetail(db, res.ticket.id);
  assert.equal(detail.ticket.status, 'RESOLVED');
  assert.equal(detail.ticket.slaStatus, 'Resolved');
  db.close();
});

// 13 & 14. Bulk CSV and JSON upload with validation
test('13 & 14. Processes bulk CSV and JSON uploads with validation and duplicate counts', () => {
  const db = getDb(':memory:');

  const csv = [
    'sender_name,sender_email,subject,body',
    '"Alice","alice@example.com","Refund for ORD-2211","My payment was deducted but order ORD-2211 was cancelled. Please refund."',
    '"Alice","alice@example.com","Following Up","Still waiting for my refund on ORD-2211."',
    '"Bad Row","not-an-email","Missing Email","This row should fail validation."',
  ].join('\n');

  const csvRes = processBulkUpload(db, 'csv', csv);
  assert.equal(csvRes.totalDetected, 3);
  assert.equal(csvRes.successfullyProcessed, 2);
  assert.equal(csvRes.duplicateRecords, 1);
  assert.equal(csvRes.failedRecords, 1);

  const json = JSON.stringify([
    {
      sender_name: 'Bob',
      sender_email: 'bob@example.com',
      subject: 'App crashes on login',
      body: 'Application crashes whenever I log in on iOS.',
    },
    {
      sender_name: 'Spammer',
      sender_email: 'promo@winfast.biz',
      subject: 'Congratulations! You won a free prize!',
      body: 'Click here to claim your free lottery jackpot cash bonus now!',
    },
  ]);

  const jsonRes = processBulkUpload(db, 'json', json);
  assert.equal(jsonRes.totalDetected, 2);
  assert.equal(jsonRes.successfullyProcessed, 2);
  assert.equal(jsonRes.failedRecords, 0);
  db.close();
});

// 15. 55-email sample dataset idempotency & cross-customer clustering
test('15. Loads 55 sample emails idempotently with thread merges and cross-customer clusters', () => {
  const db = getDb(':memory:');
  const samples = buildSampleInboxEmails();
  assert.ok(samples.length >= 50, `Expected >= 50 sample emails, got ${samples.length}`);

  let duplicates = 0;
  for (const s of samples) {
    const out = processIncomingEmail(db, s);
    if (out.duplicatePrevented) duplicates++;
  }
  assert.ok(duplicates >= 8, `Expected >= 8 merged follow-ups, got ${duplicates}`);

  // Second run must NOT insert any new records
  const countBefore = (db.prepare('SELECT COUNT(*) AS c FROM emails').get() as { c: number }).c;
  for (const s of samples) {
    processIncomingEmail(db, s);
  }
  const countAfter = (db.prepare('SELECT COUNT(*) AS c FROM emails').get() as { c: number }).c;
  assert.equal(countBefore, countAfter, 'Sample loader must be strictly idempotent');

  const clusters = detectCrossCustomerClusters(db);
  assert.ok(clusters.length >= 1, 'Expected at least 1 cross-customer issue cluster');
  db.close();
});

// 16. Diverse unseen wordings & edge-case classification accuracy
test('16. Classifies diverse unseen email wordings accurately across all 4 categories', () => {
  assert.equal(
    classifyEmail('Duplicate Billing on Student Plan ACC-8832', 'I noticed duplicate billing on my student plan invoice.').category,
    'REFUND REQUEST'
  );
  assert.equal(
    classifyEmail('Export button dead', 'Clicking Download Report does nothing at all and throws a JS console error.').category,
    'BUG REPORT'
  );
  assert.equal(
    classifyEmail('App freezes on startup', 'After updating to v3.2 the screen goes completely black and hangs forever on iPhone.').category,
    'BUG REPORT'
  );
  assert.equal(
    classifyEmail('Thank you!', 'Just wanted to say your support agent Meera was super helpful and resolved everything fast!').category,
    'GENERAL INQUIRY'
  );
  assert.equal(
    classifyEmail('Boost Google Ranking', 'Buy 5000 backlinks and SEO traffic 10x cheaper! Limited time offer! Unsubscribe anytime.').category,
    'SPAM'
  );
});

// 17. Sentiment negation & edge-case handling
test('17. Handles negated sentiments accurately ("not happy", "no problem")', () => {
  assert.equal(
    analyzeSentiment('Not happy', 'I am not happy with this experience and the app is not working.').sentiment,
    'Negative'
  );
  assert.equal(
    analyzeSentiment('No problem', 'Not bad at all, no problem with the delivery.').sentiment,
    'Positive'
  );
  assert.equal(
    analyzeSentiment('Locked out', 'My account is locked and I am unable to access anything.').sentiment,
    'Negative'
  );
});

// 18. Complex Order ID, Account ID, and requested action extraction
test('18. Extracts hyphenated Order IDs, Account IDs after colons, and broad Refund phrasings', () => {
  const ext1 = extractEmailDetails({
    senderName: '',
    senderEmail: 'sneha@example.com',
    subject: 'Broken item',
    body: 'Hi, my name is Sneha Patel. Order #88421 arrived broken. Account: ACC-4490. Please send a refund.',
    receivedAt: new Date().toISOString(),
    category: 'REFUND REQUEST',
  });
  assert.equal(ext1.customerName, 'Sneha Patel');
  assert.equal(ext1.orderId, 'ORD-88421');
  assert.equal(ext1.accountId, 'ACC-4490');
  assert.equal(ext1.requestedAction, 'Refund');

  const ext2 = extractEmailDetails({
    senderName: 'Maya',
    senderEmail: 'maya@example.com',
    subject: 'Double charge',
    body: 'Order ID: ORD-2025-9912 was double charged!',
    receivedAt: new Date().toISOString(),
    category: 'REFUND REQUEST',
  });
  assert.equal(ext2.orderId, 'ORD-2025-9912');
});

// 19. Same-sender unrelated issues stay separate & follow-up escalation tightens SLA deadline
test('19. Keeps different Order IDs and unrelated inquiries separate while tightening SLA on critical follow-up escalation', () => {
  const db = getDb(':memory:');

  const t1 = processIncomingEmail(db, {
    senderName: 'Kiran',
    senderEmail: 'kiran@test.com',
    subject: 'Refund for Order ORD-1001',
    body: 'My order ORD-1001 was cancelled after payment deduction. Please refund.',
  });
  const t2 = processIncomingEmail(db, {
    senderName: 'Kiran',
    senderEmail: 'kiran@test.com',
    subject: 'Refund for Order ORD-2002',
    body: 'My order ORD-2002 arrived damaged. Please refund.',
  });
  const t3 = processIncomingEmail(db, {
    senderName: 'Kiran',
    senderEmail: 'kiran@test.com',
    subject: 'Working hours?',
    body: 'Also what are your weekend office timings and contact phone number?',
  });

  assert.notEqual(t1.ticket.id, t2.ticket.id);
  assert.notEqual(t3.ticket.id, t1.ticket.id);
  assert.notEqual(t3.ticket.id, t2.ticket.id);

  // Follow-up escalating a standard Bug Report (12h SLA) to CRITICAL must tighten SLA to 4h
  const b1 = processIncomingEmail(db, {
    senderName: 'Nina',
    senderEmail: 'nina@test.com',
    subject: 'Search filter glitch',
    body: 'The search filter is not working and returns wrong items on the dashboard.',
  });
  assert.equal(b1.ticket.slaHours, 12);

  const b2 = processIncomingEmail(db, {
    senderName: 'Nina',
    senderEmail: 'nina@test.com',
    subject: 'Following Up — Now entire site is down!',
    body: 'Following up on my bug report, now your entire website is down for all users!',
  });
  assert.equal(b2.duplicatePrevented, true);
  assert.equal(b2.ticket.id, b1.ticket.id);
  assert.equal(b2.ticket.urgency, 'CRITICAL');
  assert.equal(b2.ticket.slaHours, 4);
  assert.equal(b2.ticket.routingQueue, 'Engineering Incident Response');

  db.close();
});

// 20. Overdue escalation preserves consistent urgency-to-priority-score mapping
test('20. Auto-escalation keeps priority score aligned with escalated urgency level', () => {
  const db = getDb(':memory:');
  const fiftyHoursAgo = new Date(Date.now() - 50 * 3600 * 1000).toISOString();

  const res = processIncomingEmail(db, {
    senderName: 'Guest',
    senderEmail: 'guest@example.com',
    subject: 'Office Hours',
    body: 'What are your office timings?',
    receivedAt: fiftyHoursAgo,
  });

  // General Inquiry SLA is 48h; 50h elapsed => Overdue, escalated from LOW -> MEDIUM
  assert.equal(res.ticket.slaStatus, 'Overdue');
  assert.equal(res.ticket.isEscalated, true);
  assert.equal(res.ticket.urgency, 'MEDIUM');
  assert.ok(
    res.ticket.priorityScore >= 50 && res.ticket.priorityScore < 82,
    `Expected MEDIUM priority score (50..81), got ${res.ticket.priorityScore}`
  );
  db.close();
});

// 21. Approaching SLA breach auto-escalation (80%+ elapsed before deadline)
test('21. Auto-escalates approaching SLA breaches (>= 80% elapsed) and updates routing queue', () => {
  const db = getDb(':memory:');
  // Standard Bug SLA is 12h; 10.5h elapsed = 87.5% => Approaching Deadline + Auto-Escalated!
  const tenAndHalfHoursAgo = new Date(Date.now() - 10.5 * 3600 * 1000).toISOString();

  const res = processIncomingEmail(db, {
    senderName: 'Vikram',
    senderEmail: 'vikram@example.com',
    subject: 'Dashboard search filter glitch',
    body: 'The dashboard search filter is not working properly when sorting by date.',
    receivedAt: tenAndHalfHoursAgo,
  });

  assert.equal(res.ticket.slaStatus, 'Approaching Deadline');
  assert.equal(res.ticket.isEscalated, true);
  const detail = getTicketDetail(db, res.ticket.id);
  assert.ok(
    detail.history.some((h) => h.eventType === 'SLA_APPROACHING_ESCALATED'),
    'Expected SLA_APPROACHING_ESCALATED history entry'
  );
  db.close();
});

// 22. Unseen judge follow-up sequences (Re: header, Ticket Code reference, natural phrasing)
test('22. Merges unseen Re: replies, Ticket Code mentions, and terse follow-up phrasing', () => {
  const db = getDb(':memory:');

  const initial = processIncomingEmail(db, {
    senderName: 'Meera',
    senderEmail: 'meera.judge@example.com',
    subject: 'Payment failure on subscription',
    body: 'My card was charged $120 for my subscription renewal but the order failed. Please refund.',
  });
  assert.equal(initial.action, 'CREATED_TICKET');

  // Unseen terse Re: reply with no Order ID
  const replyRe = processIncomingEmail(db, {
    senderName: 'Meera',
    senderEmail: 'meera.judge@example.com',
    subject: 'Re: Payment failure on subscription',
    body: 'Any news?',
  });
  assert.equal(replyRe.duplicatePrevented, true);
  assert.equal(replyRe.ticket.id, initial.ticket.id);

  // Unseen follow-up referencing only Ticket Code from alternate email
  const replyCode = processIncomingEmail(db, {
    senderName: 'Meera Assistant',
    senderEmail: 'assistant@example.com',
    subject: 'Quick check',
    body: `Checking on ${initial.ticket.ticketCode} — has this been reviewed yet?`,
  });
  assert.equal(replyCode.duplicatePrevented, true);
  assert.equal(replyCode.ticket.id, initial.ticket.id);
  assert.equal(replyCode.ticket.emailCount, 3);
  db.close();
});

// 23. Configurable high-value refund threshold and custom target queue routing
test('23. Routes high-value refunds based on configurable monetary threshold and queue name', () => {
  const db = getDb(':memory:');
  db.prepare(
    `INSERT INTO application_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run('highValueRefundThreshold', JSON.stringify(600), new Date().toISOString());
  db.prepare(
    `INSERT INTO application_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run('highValueRefundQueue', JSON.stringify('Executive Refund Desk'), new Date().toISOString());

  const highVal = processIncomingEmail(db, {
    senderName: 'Ritu',
    senderEmail: 'ritu@example.com',
    subject: 'Refund inquiry for cancelled order',
    body: 'Please help with a refund of $750 for order ORD-77881.',
  });
  assert.equal(highVal.ticket.routingQueue, 'Executive Refund Desk');

  const lowVal = processIncomingEmail(db, {
    senderName: 'Dev',
    senderEmail: 'dev@example.com',
    subject: 'Refund inquiry for small item',
    body: 'Could you please issue a refund of $45 for order ORD-77882 when convenient?',
  });
  assert.equal(lowVal.ticket.routingQueue, 'Billing & Refunds Queue');
  db.close();
});

console.log(`\nAll ${passed} automated verification suites passed!`);
