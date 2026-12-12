import type { IncomingEmailInput } from './pipeline.ts';

function hoursAgo(hours: number, baseMs: number): string {
  return new Date(baseMs - hours * 3600 * 1000).toISOString();
}

/**
 * Generates 55 realistic synthetic customer-support emails spanning:
 * - Bug Reports, Refund Requests, General Inquiries, and Spam
 * - Positive, Negative, and Neutral sentiments
 * - Multi-email differently-worded follow-up threads (duplicate prevention)
 * - Unrelated issues from the same customer (proving no false merges)
 * - Cross-customer recurring outage/bug clusters
 * - Historical timestamps that produce live Within SLA, Approaching Deadline, and Overdue states
 */
export function buildSampleInboxEmails(baseMs = Date.now()): IncomingEmailInput[] {
  return [
    // === THREAD 1: Rahul Sharma — Refund Complaint + 2 Differently Worded Follow-Ups ===
    {
      externalRef: 'SAMPLE-001',
      senderName: 'Rahul Sharma',
      senderEmail: 'rahul.sharma@example.com',
      subject: 'Refund Request for Cancelled Order ORD12345',
      body: 'Hello, I am Rahul. My order ID is ORD12345. My money was deducted from my bank account but my order was cancelled immediately after payment. Please issue a full refund as soon as possible.',
      receivedAt: hoursAgo(21.5, baseMs), // ~90% of 24h Refund SLA -> Approaching Deadline!
    },
    {
      externalRef: 'SAMPLE-002',
      senderName: 'Rahul Sharma',
      senderEmail: 'rahul.sharma@example.com',
      subject: 'Following Up',
      body: 'Hi team, I am still waiting for my refund. It has been several hours and I have not received any confirmation about the deducted amount.',
      receivedAt: hoursAgo(12.0, baseMs),
    },
    {
      externalRef: 'SAMPLE-003',
      senderName: 'Rahul Sharma',
      senderEmail: 'rahul.sharma@example.com',
      subject: 'Urgent Help',
      body: 'Please resolve my previous complaint right away. I am extremely disappointed with the delay on my pending refund.',
      receivedAt: hoursAgo(4.5, baseMs),
    },

    // === THREAD 2: Critical Site Outage (Overdue 4h Critical Bug SLA -> Auto-Escalated!) ===
    {
      externalRef: 'SAMPLE-004',
      senderName: 'Meera Krishnan',
      senderEmail: 'meera.krishnan@enterprisehub.in',
      subject: 'Production Portal Down — Entire Website Unreachable',
      body: 'Urgent! Your entire website is down for our entire operations team under Account ID ACC-8841. Every user gets HTTP 503 Service Unavailable and cannot process orders.',
      receivedAt: hoursAgo(5.8, baseMs), // > 4h Critical Bug SLA -> Overdue & Auto-Escalated!
    },
    {
      externalRef: 'SAMPLE-005',
      senderName: 'Meera Krishnan',
      senderEmail: 'meera.krishnan@enterprisehub.in',
      subject: 'Still Completely Offline — Need Immediate Update',
      body: 'Following up on our outage report. The portal is still down with 503 errors and blocking all customer transactions. Please escalate to engineering immediately.',
      receivedAt: hoursAgo(2.2, baseMs),
    },

    // === THREAD 3: Cross-Customer Checkout Crash Cluster (3 different customers) ===
    {
      externalRef: 'SAMPLE-006',
      senderName: 'Arjun Patel',
      senderEmail: 'arjun.patel@gmail.com',
      subject: 'Checkout Page Freezes and Throws Error 500 on Payment Submit',
      body: 'Whenever I click Pay Now on the checkout page, the browser freezes and throws an Error 500 Internal Server Error. Account ID ACC-3319. Please fix this bug.',
      receivedAt: hoursAgo(6.2, baseMs),
    },
    {
      externalRef: 'SAMPLE-007',
      senderName: 'Sneha Reddy',
      senderEmail: 'sneha.reddy@techmail.in',
      subject: 'Cannot Complete Checkout — Payment Gateway Timeout Error 504',
      body: 'Hi support, checkout button freezes every time I submit my card details and fails with a payment gateway timeout error 504. Please investigate urgently.',
      receivedAt: hoursAgo(3.4, baseMs), // Approaching 4h/12h bug SLA
    },
    {
      externalRef: 'SAMPLE-008',
      senderName: 'Rohan Kulkarni',
      senderEmail: 'rohan.kulkarni@outlook.com',
      subject: 'Checkout Crash Blocking Order Placement',
      body: 'The checkout page crashes with Error 500 whenever I try to complete payment on Chrome and Safari. Tried three times and the payment submit fails every time.',
      receivedAt: hoursAgo(1.8, baseMs),
    },
    {
      externalRef: 'SAMPLE-009',
      senderName: 'Rohan Kulkarni',
      senderEmail: 'rohan.kulkarni@outlook.com',
      subject: 'Second Reminder — Checkout Still Failing',
      body: 'Just following up on my earlier bug report. The checkout submit button still crashes with error 500.',
      receivedAt: hoursAgo(0.7, baseMs),
    },

    // === THREAD 4: Priya Nair — Mobile App Login Crash + 2 Follow-Ups ===
    {
      externalRef: 'SAMPLE-010',
      senderName: 'Priya Nair',
      senderEmail: 'priya.nair@workmail.com',
      subject: 'Mobile App Crashes Whenever I Log In',
      body: 'After updating the Android app yesterday, the application crashes whenever I log in with my credentials. Account ID ACC-7720. Please fix this login crash.',
      receivedAt: hoursAgo(14.5, baseMs), // > 12h Standard Bug SLA -> Overdue!
    },
    {
      externalRef: 'SAMPLE-011',
      senderName: 'Priya Nair',
      senderEmail: 'priya.nair@workmail.com',
      subject: 'Any Update on Mobile Login Issue?',
      body: 'I am still waiting for a fix for the app crashing on login. I have reinstalled twice and it still force closes immediately.',
      receivedAt: hoursAgo(7.1, baseMs),
    },
    {
      externalRef: 'SAMPLE-012',
      senderName: 'Priya Nair',
      senderEmail: 'priya.nair@workmail.com',
      subject: 'Still Locked Out of Mobile App',
      body: 'Following up again — I still cannot sign in because the mobile app crashes on startup. Please resolve my previous complaint.',
      receivedAt: hoursAgo(1.5, baseMs),
    },

    // === THREAD 5: Ananya Iyer — Double Payment Deduction + Follow-Up ===
    {
      externalRef: 'SAMPLE-013',
      senderName: 'Ananya Iyer',
      senderEmail: 'ananya.iyer@gmail.com',
      subject: 'My Payment Was Deducted Twice for Order ORD-44901',
      body: 'Hello team, my payment was deducted twice via UPI for Order ORD-44901. Both transactions show debited in my bank statement. Please refund the duplicate charge.',
      receivedAt: hoursAgo(26.0, baseMs), // > 24h Refund SLA -> Overdue!
    },
    {
      externalRef: 'SAMPLE-014',
      senderName: 'Ananya Iyer',
      senderEmail: 'ananya.iyer@gmail.com',
      subject: 'Reminder Regarding Duplicate UPI Charge',
      body: 'Checking in again on my double deduction refund for ORD-44901. The extra amount has still not been reversed.',
      receivedAt: hoursAgo(9.0, baseMs),
    },

    // === THREAD 6: Vikram Desai — Damaged Laptop + Follow-Up ===
    {
      externalRef: 'SAMPLE-015',
      senderName: 'Vikram Desai',
      senderEmail: 'vikram.desai@studio.co',
      subject: 'Laptop Arrived Damaged — Requesting Replacement',
      body: 'Hello, I am Vikram Desai. My order ID is ORD-78210. I purchased a laptop, but it arrived damaged with a cracked screen and dented hinge. Please arrange a replacement.',
      receivedAt: hoursAgo(19.8, baseMs), // Approaching 24h Refund SLA!
    },
    {
      externalRef: 'SAMPLE-016',
      senderName: 'Vikram Desai',
      senderEmail: 'vikram.desai@studio.co',
      subject: 'Follow-Up on Cracked Laptop Replacement',
      body: 'Hi, following up on my previous message about damaged laptop ORD-78210. Could you confirm when pickup will be scheduled?',
      receivedAt: hoursAgo(6.0, baseMs),
    },

    // === UNRELATED ISSUES FROM SAME SENDER (Kavita Menon) — MUST NOT MERGE ===
    {
      externalRef: 'SAMPLE-017',
      senderName: 'Kavita Menon',
      senderEmail: 'kavita.menon@designcraft.in',
      subject: 'Refund for Missing Accessories in Order ORD-5102',
      body: 'Hi support, my order ORD-5102 arrived without the power adapter and carrying case. Please issue a partial refund for the missing items.',
      receivedAt: hoursAgo(10.5, baseMs),
    },
    {
      externalRef: 'SAMPLE-018',
      senderName: 'Kavita Menon',
      senderEmail: 'kavita.menon@designcraft.in',
      subject: 'Invoice PDF Export Bug in Billing Dashboard',
      body: 'Separately, I noticed a software bug when exporting monthly PDF invoices from the web dashboard on Firefox. The downloaded file is corrupted and throws a parse error. Account ID ACC-5590.',
      receivedAt: hoursAgo(3.0, baseMs),
    },

    // === MORE BUG REPORTS (Diverse Technical Issues) ===
    {
      externalRef: 'SAMPLE-019',
      senderName: 'Siddharth Verma',
      senderEmail: 'siddharth.v@cloudops.io',
      subject: 'Two-Factor Authentication OTP Never Arrives',
      body: 'I am stuck in a login loop because two factor authentication OTP codes never arrive via SMS or email. Account ID ACC-9104. Please investigate.',
      receivedAt: hoursAgo(9.8, baseMs), // Approaching 12h Bug SLA!
    },
    {
      externalRef: 'SAMPLE-020',
      senderName: 'Neha Joshi',
      senderEmail: 'neha.joshi@fintech.in',
      subject: 'Database Sync Error — Saved Reports Disappeared',
      body: 'After your update this morning, our analytics dashboard shows a database sync error and all saved Q4 records disappeared! Account ID ACC-6002. Critical data loss issue!',
      receivedAt: hoursAgo(2.9, baseMs),
    },
    {
      externalRef: 'SAMPLE-021',
      senderName: 'Deepak Rao',
      senderEmail: 'deepak.rao@logistics.co',
      subject: 'Search Filter Not Working on Orders Page',
      body: 'The date range search filter on the Orders page returns unrelated results and overlaps text in Safari. Not urgent, just logging a UI glitch.',
      receivedAt: hoursAgo(8.4, baseMs),
    },
    {
      externalRef: 'SAMPLE-022',
      senderName: 'Pooja Bhatia',
      senderEmail: 'pooja.bhatia@retailx.in',
      subject: 'Webhook API Returning 403 Unauthorized Error',
      body: 'Our inventory webhook integration started returning HTTP 403 Unauthorized errors even with a valid token since midnight. Account ID ACC-4418. Please resolve.',
      receivedAt: hoursAgo(5.1, baseMs),
    },
    {
      externalRef: 'SAMPLE-023',
      senderName: 'Aditya Malhotra',
      senderEmail: 'aditya.m@devhub.io',
      subject: 'Password Reset Link Returns 404 Page Not Found',
      body: 'Every time I request a password reset link, clicking the link redirects to a 404 page not found error. Unable to access my account ACC-1182.',
      receivedAt: hoursAgo(4.2, baseMs),
    },
    {
      externalRef: 'SAMPLE-024',
      senderName: 'Swati Hegde',
      senderEmail: 'swati.hegde@hubballitech.in',
      subject: 'Mobile App Freezes When Uploading Receipt Attachment',
      body: 'On iOS 18, attempting to attach a JPEG receipt in the support form causes the page to get stuck on a loading spinner and freeze.',
      receivedAt: hoursAgo(2.6, baseMs),
    },
    {
      externalRef: 'SAMPLE-025',
      senderName: 'Manish Tiwari',
      senderEmail: 'manish.tiwari@agency.in',
      subject: 'Dark Mode Contrast Glitch in Settings Panel',
      body: 'In dark mode on macOS Chrome, the dropdown labels in the Settings panel are barely readable due to a CSS layout glitch.',
      receivedAt: hoursAgo(6.5, baseMs),
    },

    // === MORE REFUND REQUESTS ===
    {
      externalRef: 'SAMPLE-026',
      senderName: 'Divya Subramanian',
      senderEmail: 'divya.s@mail.com',
      subject: 'Unauthorized Subscription Renewal Charge — Need Refund',
      body: 'I cancelled my free trial three days ago under Account ID ACC-2291, yet my credit card was billed today for the annual plan. Please cancel the subscription and refund my money immediately.',
      receivedAt: hoursAgo(15.2, baseMs),
    },
    {
      externalRef: 'SAMPLE-027',
      senderName: 'Divya Subramanian',
      senderEmail: 'divya.s@mail.com',
      subject: 'Checking Status of My Cancelled Trial Refund',
      body: 'Hi, following up on the unauthorized renewal charge on ACC-2291. Please let me know when the credit back will be initiated.',
      receivedAt: hoursAgo(4.0, baseMs),
    },
    {
      externalRef: 'SAMPLE-028',
      senderName: 'Karan Kapoor',
      senderEmail: 'karan.kapoor@gmail.com',
      subject: 'Wrong Product Delivered in Package ORD-66341',
      body: 'I ordered a wireless ergonomic mouse (Order ORD-66341) but received a wired keyboard instead. Please arrange a return pickup and issue a full refund.',
      receivedAt: hoursAgo(11.4, baseMs),
    },
    {
      externalRef: 'SAMPLE-029',
      senderName: 'Nisha Agarwal',
      senderEmail: 'nisha.agarwal@yahoo.com',
      subject: 'Order Never Arrived — Lost in Transit ORD-90211',
      body: 'My shipment ORD-90211 has been stuck in transit for 12 days and the courier confirmed it is lost. I am frustrated and want a complete refund to my original payment method.',
      receivedAt: hoursAgo(20.4, baseMs), // Approaching 24h Refund SLA
    },
    {
      externalRef: 'SAMPLE-030',
      senderName: 'Suresh Gowda',
      senderEmail: 'suresh.gowda@karnatakabiz.in',
      subject: 'Overcharged on Monthly Invoice INV-2026-881',
      body: 'Our enterprise billing invoice INV-2026-881 billed us for 25 seats instead of 15 seats. Please adjust the overcharged amount and reimburse the difference.',
      receivedAt: hoursAgo(7.8, baseMs),
    },
    {
      externalRef: 'SAMPLE-031',
      senderName: 'Tanvi Deshmukh',
      senderEmail: 'tanvi.d@creative.in',
      subject: 'Defective Headphones — Left Earcup Not Working ORD-31094',
      body: 'The Bluetooth headphones from Order ORD-31094 arrived defective; the left earcup produces zero audio. Please initiate a return and refund.',
      receivedAt: hoursAgo(5.4, baseMs),
    },
    {
      externalRef: 'SAMPLE-032',
      senderName: 'Tanvi Deshmukh',
      senderEmail: 'tanvi.d@creative.in',
      subject: 'Following Up on Defective Headphones Return',
      body: 'Still waiting for a return shipping label for Order ORD-31094. Please respond soon.',
      receivedAt: hoursAgo(1.2, baseMs),
    },
    {
      externalRef: 'SAMPLE-033',
      senderName: 'Nikhil Bansal',
      senderEmail: 'nikhil.bansal@gmail.com',
      subject: 'Refund Still Pending After 10 Days for ORD-11904',
      body: 'My return for ORD-11904 was received by your warehouse 10 days ago, yet my refund is still pending and not credited to my bank account. This is unacceptable.',
      receivedAt: hoursAgo(16.8, baseMs),
    },
    {
      externalRef: 'SAMPLE-034',
      senderName: 'Aishwarya Rao',
      senderEmail: 'aishwarya.rao@edu.in',
      subject: 'Duplicate Billing on Student Plan ACC-8832',
      body: 'Hello, I noticed two identical charges on my debit card for my Student Plan under Account ID ACC-8832. Could you please reverse the duplicate charge?',
      receivedAt: hoursAgo(3.9, baseMs),
    },

    // === GENERAL INQUIRIES (Neutral, Positive, and Delivery Delay Medium) ===
    {
      externalRef: 'SAMPLE-035',
      senderName: 'Harshvardhan Patil',
      senderEmail: 'harsh.patil@college.edu',
      subject: 'What Are Your Working Hours and Office Address?',
      body: 'Hello, could you please share your customer support working hours and your main office address in Bengaluru? Thank you.',
      receivedAt: hoursAgo(18.0, baseMs),
    },
    {
      externalRef: 'SAMPLE-036',
      senderName: 'Ritika Sen',
      senderEmail: 'ritika.sen@startup.io',
      subject: 'Enterprise Volume Pricing and Product Demo Inquiry',
      body: 'Hi team, we are evaluating your platform for 80 support agents. Do you offer enterprise volume pricing plans and can we schedule a product walkthrough demo next week?',
      receivedAt: hoursAgo(13.5, baseMs),
    },
    {
      externalRef: 'SAMPLE-037',
      senderName: 'Gaurav Mehta',
      senderEmail: 'gaurav.mehta@gmail.com',
      subject: 'My Delivery Is Delayed for Order ORD-77412',
      body: 'Hi, my delivery is delayed by three days for Order ORD-77412. Could you please check the shipment tracking status and provide an updated ETA?',
      receivedAt: hoursAgo(9.2, baseMs),
    },
    {
      externalRef: 'SAMPLE-038',
      senderName: 'Shreya Banerjee',
      senderEmail: 'shreya.b@outlook.com',
      subject: 'I Love Your Service — Quick Question on Upgrading',
      body: 'Hi there! First, I love your service and your onboarding team was amazing and super helpful. How can I upgrade my subscription plan from Basic to Professional?',
      receivedAt: hoursAgo(11.0, baseMs),
    },
    {
      externalRef: 'SAMPLE-039',
      senderName: 'Pranav Joshi',
      senderEmail: 'pranav.joshi@exports.co',
      subject: 'International Shipping Policy to Germany',
      body: 'Do you ship internationally to Europe (specifically Germany) and what are the standard delivery timelines and customs policies?',
      receivedAt: hoursAgo(22.0, baseMs),
    },
    {
      externalRef: 'SAMPLE-040',
      senderName: 'Lakshmi Narayanan',
      senderEmail: 'lakshmi.n@chennai.org',
      subject: 'Where Can I Download My GST Tax Invoice?',
      body: 'Good afternoon. Where can I download the official GST tax invoice for Order ORD-40219? Account ID ACC-7120. Please provide instructions.',
      receivedAt: hoursAgo(14.0, baseMs),
    },
    {
      externalRef: 'SAMPLE-041',
      senderName: 'Varun Chawla',
      senderEmail: 'varun.chawla@mail.com',
      subject: 'Warranty Policy for Mechanical Keyboards',
      body: 'Can you explain the warranty policy and return window for electronics purchased during the holiday sale?',
      receivedAt: hoursAgo(40.5, baseMs), // Approaching 48h Inquiry SLA!
    },
    {
      externalRef: 'SAMPLE-042',
      senderName: 'Anjali Kulkarni',
      senderEmail: 'anjali.k@hubli.edu',
      subject: 'Thank You for the Wonderful Support Experience',
      body: 'Just wanted to say thank you so much! Your support agent resolved my setup question quickly and smoothly. Outstanding and reliable service!',
      receivedAt: hoursAgo(6.8, baseMs),
    },
    {
      externalRef: 'SAMPLE-043',
      senderName: 'Kishore Babu',
      senderEmail: 'kishore.babu@corp.in',
      subject: 'Bulk CSV Import Format Documentation Request',
      body: 'Could you share documentation for the bulk CSV import format and required column headers for migrating our legacy support records?',
      receivedAt: hoursAgo(4.9, baseMs),
    },
    {
      externalRef: 'SAMPLE-044',
      senderName: 'Bhavna Shetty',
      senderEmail: 'bhavna.shetty@studio.in',
      subject: 'How Do I Update My Shipping Address?',
      body: 'Hello, how do I update my billing email address and default shipping location in my account profile ACC-3902?',
      receivedAt: hoursAgo(2.1, baseMs),
    },
    {
      externalRef: 'SAMPLE-045',
      senderName: 'Mohit Saxena',
      senderEmail: 'mohit.saxena@tech.in',
      subject: 'macOS and Linux Compatibility Question',
      body: 'Is your desktop sync utility compatible with macOS Sequoia and Ubuntu Linux 24.04? Looking forward to your clarification.',
      receivedAt: hoursAgo(1.4, baseMs),
    },
    {
      externalRef: 'SAMPLE-046',
      senderName: 'Pallavi Deshpande',
      senderEmail: 'pallavi.d@gmail.com',
      subject: 'Student Discount Eligibility',
      body: 'Hi! I am a Computer Science Engineering student. Do you offer student discounts for academic hackathon teams?',
      receivedAt: hoursAgo(0.9, baseMs),
    },

    // === SPAM MESSAGES ===
    {
      externalRef: 'SAMPLE-047',
      senderName: 'Global Prize Desk',
      senderEmail: 'winner@lucky-rewards-promo.biz',
      subject: 'Congratulations! You Won a Free Prize — Claim Now!!!',
      body: 'Congratulations! You have won a FREE iPhone 17 Pro and $5,000 cash bonus lottery reward! Click here immediately to claim your prize! Limited time offer — act now!!!',
      receivedAt: hoursAgo(17.5, baseMs),
    },
    {
      externalRef: 'SAMPLE-048',
      senderName: 'Crypto Alpha Signals',
      senderEmail: 'promo@fast-crypto-wealth.xyz',
      subject: 'Make Money Fast! Guaranteed 500% Crypto Trading Returns',
      body: 'Earn $5000 per week working from home with our secret bitcoin trading formula! Guaranteed returns with zero risk. Click here to invest now! Unsubscribe anytime.',
      receivedAt: hoursAgo(13.0, baseMs),
    },
    {
      externalRef: 'SAMPLE-049',
      senderName: 'RankBoost SEO Agency',
      senderEmail: 'sales@cheap-backlinks-pro.net',
      subject: 'Buy Cheap Followers and 10,000 SEO Backlinks — 95% Off!',
      body: 'Boost your website traffic 10x today! Buy cheap followers and high-authority SEO backlinks with promo code BOOST95. Limited time offer, click here to order today!',
      receivedAt: hoursAgo(9.5, baseMs),
    },
    {
      externalRef: 'SAMPLE-050',
      senderName: 'Royal Jackpot Club',
      senderEmail: 'offers@spin-casino-vip.co',
      subject: 'Exclusive Casino Jackpot — 200 Free Spins No Deposit!',
      body: 'Claim your exclusive casino jackpot bonus with 200 free spins and no deposit required! Act now and win huge cash vouchers! Click here to register.',
      receivedAt: hoursAgo(5.2, baseMs),
    },
    {
      externalRef: 'SAMPLE-051',
      senderName: 'Luxury Timepiece Deals',
      senderEmail: 'deals@replica-watch-flash.shop',
      subject: 'Flash Sale: Luxury Watches Replica 95% OFF Free Gift',
      body: 'Unbelievable flash sale! Luxury Swiss replica watches 95% off plus free gift voucher! Order today before stock runs out! Click here now!',
      receivedAt: hoursAgo(2.3, baseMs),
    },

    // === EXTRA REALISTIC CASES (Ambiguous Manual Review + Multi-Turn Thread) ===
    {
      externalRef: 'SAMPLE-052',
      senderName: 'Rakesh Nair',
      senderEmail: 'rakesh.nair@enterprise.co',
      subject: 'Need Assistance Today',
      body: 'Hi, please look into this as soon as you get a chance. Let me know what you think.',
      receivedAt: hoursAgo(3.2, baseMs), // Intentionally vague -> low confidence -> Manual Review Recommended!
    },
    {
      externalRef: 'SAMPLE-053',
      senderName: 'Nikhil Bansal',
      senderEmail: 'nikhil.bansal@gmail.com',
      subject: 'Urgent Escalation — Refund ORD-11904 Still Missing',
      body: 'This is my second reminder regarding Order ORD-11904. I am still waiting for my refund and need someone from senior billing to resolve my previous complaint today.',
      receivedAt: hoursAgo(2.4, baseMs), // Merges into Nikhil's ORD-11904 ticket!
    },
    {
      externalRef: 'SAMPLE-054',
      senderName: 'Sandeep Kulkarni',
      senderEmail: 'sandeep.k@hubballi.org',
      subject: 'Mobile App Crashes When Viewing Saved Tickets',
      body: 'Hello support, the Android app crashes immediately whenever I tap on Saved Tickets after logging in. Account ID ACC-6421. Error trace says NullPointerException.',
      receivedAt: hoursAgo(1.1, baseMs),
    },
    {
      externalRef: 'SAMPLE-055',
      senderName: 'Meenakshi Iyer',
      senderEmail: 'meenakshi.iyer@design.co',
      subject: 'Delivery Delayed — Order ORD-84519 Still Not Dispatched',
      body: 'Hi team, my delivery is delayed for Order ORD-84519. It has been in processing status for four days. Could you please check and provide a delivery update?',
      receivedAt: hoursAgo(0.5, baseMs),
    },
  ];
}
