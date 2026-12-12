"""Synthetic 54-email realistic customer-support dataset for one-click Load Sample Inbox."""

from datetime import timedelta
from typing import Dict, List

from .models import utc_now


def build_sample_inbox_emails() -> List[Dict]:
    """
    Generate 54 realistic customer-support emails spanning:
    - Bug reports (critical & standard)
    - Refund requests (with & without Order IDs)
    - General inquiries (neutral & positive)
    - Spam
    - Multi-email follow-up threads & duplicates
    - Varied timestamps (recent, approaching SLA, and overdue for live SLA metrics)
    """
    now = utc_now()

    def ts(hours_ago: float):
        return now - timedelta(hours=hours_ago)

    records = [
        # --- Sequence 1: Critical Bug Report + Follow-up (Overdue SLA > 4h) ---
        {
            "message_uid": "SAMPLE-001",
            "sender_name": "Arjun Mehta",
            "sender_email": "arjun.mehta@fintechcorp.in",
            "subject": "URGENT: Your entire website is down for our team",
            "body": "Hello, I am Arjun Mehta. Account ID ACC40912. Your entire website is down and returning 502 Bad Gateway errors for all users in our organization. Please fix this outage immediately.",
            "received_at": ts(5.2),
            "demo_status": "TICKET CREATED",
        },
        {
            "message_uid": "SAMPLE-002",
            "sender_name": "Arjun Mehta",
            "sender_email": "arjun.mehta@fintechcorp.in",
            "subject": "Following Up on website outage",
            "body": "Hi team, I am following up on my previous complaint. Our portal is still completely inaccessible and we urgently need an update.",
            "received_at": ts(2.5),
        },

        # --- Sequence 2: Refund Request + 2 Differently Worded Follow-ups (Approaching SLA ~20h of 24h) ---
        {
            "message_uid": "SAMPLE-003",
            "sender_name": "Sneha Nair",
            "sender_email": "sneha.nair@gmail.com",
            "subject": "Refund Request for cancelled order",
            "body": "Hi, my name is Sneha Nair. My order ID is ORD78421. My money was deducted from my card, but my order was cancelled immediately on checkout. Please process a full refund.",
            "received_at": ts(20.5),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-004",
            "sender_name": "Sneha Nair",
            "sender_email": "sneha.nair@gmail.com",
            "subject": "Following Up",
            "body": "Hello, I am still waiting for my refund for the cancelled order. Could you check when the amount will be credited?",
            "received_at": ts(10.0),
        },
        {
            "message_uid": "SAMPLE-005",
            "sender_name": "Sneha Nair",
            "sender_email": "sneha.nair@gmail.com",
            "subject": "Urgent Help",
            "body": "Please resolve my previous complaint. It has been several hours with no update on my deducted amount.",
            "received_at": ts(2.0),
        },

        # --- Sequence 3: Double Payment High Priority + Duplicate Complaint ---
        {
            "message_uid": "SAMPLE-006",
            "sender_name": "Vikram Desai",
            "sender_email": "vikram.desai@outlook.com",
            "subject": "Charged twice for order ORD55102",
            "body": "Hello, I am Vikram Desai. My payment was deducted twice for order ORD55102 on my Visa card. I am very frustrated by this billing error. Please refund the duplicate charge.",
            "received_at": ts(7.0),
            "demo_status": "TICKET CREATED",
        },
        {
            "message_uid": "SAMPLE-007",
            "sender_name": "Vikram Desai",
            "sender_email": "vikram.desai@outlook.com",
            "subject": "Re: Charged twice for order ORD55102",
            "body": "Checking in again on order ORD55102 where I was charged twice. Please reverse the second transaction.",
            "received_at": ts(1.8),
        },

        # --- Sequence 4: Login Crash Bug (Approaching 12h Standard Bug SLA ~10h elapsed) ---
        {
            "message_uid": "SAMPLE-008",
            "sender_name": "Priya Sharma",
            "sender_email": "priya.sharma@cloudmail.com",
            "subject": "Application crashes whenever I log in",
            "body": "Hi support, I am Priya Sharma (Account ACC88210). The application crashes whenever I log in using Chrome or Firefox on Windows. I am locked out of my workspace.",
            "received_at": ts(10.2),
            "demo_status": "NEW",
        },
        {
            "message_uid": "SAMPLE-009",
            "sender_name": "Priya Sharma",
            "sender_email": "priya.sharma@cloudmail.com",
            "subject": "Still unable to login",
            "body": "Following up on the crash on login bug for ACC88210. Still crashing immediately after entering my password.",
            "received_at": ts(3.1),
        },

        # --- Sequence 5: Same sender, TWO UNRELATED issues (must create 2 separate tickets!) ---
        {
            "message_uid": "SAMPLE-010",
            "sender_name": "Karan Malhotra",
            "sender_email": "karan.m@techstart.io",
            "subject": "Damaged monitor in ORD91004",
            "body": "Hello, I am Karan. My order ID is ORD91004. The monitor arrived with a cracked screen. Please arrange a replacement or full refund.",
            "received_at": ts(14.0),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-011",
            "sender_name": "Karan Malhotra",
            "sender_email": "karan.m@techstart.io",
            "subject": "What are your enterprise pricing tiers?",
            "body": "Hi team, separately from my order issue, could you share your enterprise pricing brochure and office timings for a sales call?",
            "received_at": ts(11.0),
            "demo_status": "RESOLVED",
        },

        # --- Resolved Tickets for Realistic Resolution & Analytics Data ---
        {
            "message_uid": "SAMPLE-012",
            "sender_name": "Ananya Iyer",
            "sender_email": "ananya.iyer@designhub.co",
            "subject": "Export to PDF creates blank file",
            "body": "Hello, I am Ananya Iyer. When exporting analytics reports to PDF, the downloaded file is blank. Account ACC12044. Please fix this bug.",
            "received_at": ts(36.0),
            "demo_status": "RESOLVED",
        },
        {
            "message_uid": "SAMPLE-013",
            "sender_name": "Rohan Kulkarni",
            "sender_email": "rohan.k@gmail.com",
            "subject": "Refund for returned headphones ORD33219",
            "body": "Hi, my name is Rohan Kulkarni. I returned the defective headphones under order ORD33219 five days ago. Please process my refund.",
            "received_at": ts(42.0),
            "demo_status": "RESOLVED",
        },
        {
            "message_uid": "SAMPLE-014",
            "sender_name": "Meera Krishnan",
            "sender_email": "meera.k@eduplus.org",
            "subject": "Thank you for the wonderful support!",
            "body": "Hello team, I love your service! Your support agent solved my invoice question quickly and politely. Keep up the great work.",
            "received_at": ts(30.0),
            "demo_status": "RESOLVED",
        },
        {
            "message_uid": "SAMPLE-015",
            "sender_name": "Devansh Joshi",
            "sender_email": "devansh.joshi@retailpro.in",
            "subject": "Office address and working hours",
            "body": "Please provide your office address and working hours for our courier pickup.",
            "received_at": ts(28.0),
            "demo_status": "RESOLVED",
        },
        {
            "message_uid": "SAMPLE-016",
            "sender_name": "Neha Kapoor",
            "sender_email": "neha.kapoor@yahoo.com",
            "subject": "Password reset link returns 404 error",
            "body": "Hi, I am Neha Kapoor. Clicking the password reset link redirects to a broken 404 page. Account ID ACC61209.",
            "received_at": ts(26.0),
            "demo_status": "RESOLVED",
        },

        # --- More Bug Reports (varied severity) ---
        {
            "message_uid": "SAMPLE-017",
            "sender_name": "Siddharth Rao",
            "sender_email": "siddharth.rao@opsflow.com",
            "subject": "Production outage: payment gateway down for all users",
            "body": "CRITICAL ALERT: Payment gateway down and checkout is completely broken for all users on our storefront. Account ACC99001.",
            "received_at": ts(1.2),
            "demo_status": "TICKET CREATED",
        },
        {
            "message_uid": "SAMPLE-018",
            "sender_name": "Tanvi Bansal",
            "sender_email": "tanvi.bansal@gmail.com",
            "subject": "Mobile app freezes on order history page",
            "body": "Hello, I am Tanvi. My mobile app freezes every time I tap on order history on Android 15. Please look into this bug.",
            "received_at": ts(6.0),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-019",
            "sender_name": "Amitabh Verma",
            "sender_email": "amitabh.v@logistics.in",
            "subject": "API webhook throwing 500 internal server error",
            "body": "Hi engineering team, our webhook integration started returning 500 internal server error and timeout exceptions since morning. Account ACC77321.",
            "received_at": ts(14.5),  # Overdue (>12h standard bug)
            "demo_status": "NEW",
        },
        {
            "message_uid": "SAMPLE-020",
            "sender_name": "Pooja Hegde",
            "sender_email": "pooja.hegde@studio.in",
            "subject": "Search bar returns zero results",
            "body": "When I type any product name into the search bar, it fails with a JavaScript error and shows nothing.",
            "received_at": ts(4.5),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-021",
            "sender_name": "Nikhil Kamath",
            "sender_email": "nikhil.k@startuphub.co",
            "subject": "2FA token error while updating billing settings",
            "body": "Hello, I am Nikhil. Two factor authentication keeps saying invalid token error when I try to save billing settings under ACC30198.",
            "received_at": ts(8.5),
            "demo_status": "TICKET CREATED",
        },
        {
            "message_uid": "SAMPLE-022",
            "sender_name": "Ishita Sen",
            "sender_email": "ishita.sen@kolkatamail.com",
            "subject": "Upload button not working on Safari",
            "body": "Hi, the document upload button does not work on Safari browser. Clicking it does nothing.",
            "received_at": ts(3.5),
            "demo_status": "NEW",
        },
        {
            "message_uid": "SAMPLE-023",
            "sender_name": "Gaurav Tiwari",
            "sender_email": "gaurav.t@enterprise.in",
            "subject": "Session timeout every two minutes",
            "body": "Our team is experiencing frequent session timeouts every two minutes while editing customer records. Account ACC55412.",
            "received_at": ts(5.8),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-024",
            "sender_name": "Ritu Chauhan",
            "sender_email": "ritu.chauhan@gmail.com",
            "subject": "Dashboard charts fail to load",
            "body": "The analytics dashboard fails to load charts and freezes my browser tab after the latest update.",
            "received_at": ts(2.2),
            "demo_status": "NEW",
        },

        # --- More Refund Requests + Duplicate ---
        {
            "message_uid": "SAMPLE-025",
            "sender_name": "Manish Tiwari",
            "sender_email": "manish.t@rediffmail.com",
            "subject": "Refund pending for order ORD66210",
            "body": "Hello, I am Manish Tiwari. Order ORD66210 was cancelled last week and I am extremely disappointed that my refund is still pending.",
            "received_at": ts(26.5),  # Overdue (>24h refund SLA)
            "demo_status": "TICKET CREATED",
        },
        {
            "message_uid": "SAMPLE-026",
            "sender_name": "Manish Tiwari",
            "sender_email": "manish.t@rediffmail.com",
            "subject": "Any update on ORD66210 refund?",
            "body": "Still waiting for any update on order ORD66210 refund. This delay is unacceptable.",
            "received_at": ts(4.0),
        },
        {
            "message_uid": "SAMPLE-027",
            "sender_name": "Divya Menon",
            "sender_email": "divya.menon@kochi.in",
            "subject": "Unauthorized subscription renewal charge",
            "body": "Hi, my name is Divya Menon. Account ACC20911 was charged an unauthorized renewal fee after I cancelled. Please reimburse the full amount.",
            "received_at": ts(9.0),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-028",
            "sender_name": "Suresh Raina",
            "sender_email": "suresh.r@mail.com",
            "subject": "Wrong item delivered for ORD44908",
            "body": "Hello, I am Suresh. I ordered a wireless keyboard under ORD44908, but received a mouse instead. Please arrange a return and full refund.",
            "received_at": ts(12.5),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-029",
            "sender_name": "Kavita Reddy",
            "sender_email": "kavita.reddy@hyderabad.co",
            "subject": "Amount debited but booking failed",
            "body": "Money was debited from my bank account for order ORD81920, yet the site showed transaction failed. Please refund my money.",
            "received_at": ts(6.2),
            "demo_status": "NEW",
        },
        {
            "message_uid": "SAMPLE-030",
            "sender_name": "Harsh Vardhan",
            "sender_email": "harsh.v@gmail.com",
            "subject": "Damaged coffee maker arrived ORD19283",
            "body": "Hello, I am Harsh. Order ID ORD19283 arrived damaged with a broken glass carafe. Please issue a refund or send a replacement.",
            "received_at": ts(15.0),
            "demo_status": "TICKET CREATED",
        },
        {
            "message_uid": "SAMPLE-031",
            "sender_name": "Alok Nath",
            "sender_email": "alok.n@corp.in",
            "subject": "Security deposit refund request",
            "body": "I closed my corporate account ACC10492 last month and need my security deposit credited back.",
            "received_at": ts(18.0),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-032",
            "sender_name": "Shreya Ghosh",
            "sender_email": "shreya.ghosh@gmail.com",
            "subject": "Missing item in package ORD77401",
            "body": "Hi team, I am Shreya. One item from order ORD77401 was missing from the box. Please either ship the missing item or refund its cost.",
            "received_at": ts(5.0),
            "demo_status": "NEW",
        },

        # --- General Inquiries (Neutral, Positive, Delayed Delivery Medium) ---
        {
            "message_uid": "SAMPLE-033",
            "sender_name": "Aarav Patel",
            "sender_email": "aarav.patel@ahmedabad.in",
            "subject": "My delivery is delayed for ORD50291",
            "body": "Hello, I am Aarav. My delivery is delayed for order ORD50291. Could you share the updated tracking and expected arrival date?",
            "received_at": ts(8.0),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-034",
            "sender_name": "Nandini Rao",
            "sender_email": "nandini.rao@gmail.com",
            "subject": "What are your working hours?",
            "body": "Hi, what are your customer support working hours on Saturdays and public holidays?",
            "received_at": ts(16.0),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-035",
            "sender_name": "Pranav Kulkarni",
            "sender_email": "pranav@pune.tech",
            "subject": "Love your service and fast onboarding!",
            "body": "Just wanted to say I love your service! The new dashboard is super clean and very helpful for our operations team.",
            "received_at": ts(13.0),
            "demo_status": "RESOLVED",
        },
        {
            "message_uid": "SAMPLE-036",
            "sender_name": "Deepika Padukone",
            "sender_email": "deepika.p@studio.co",
            "subject": "Where can I download my tax invoice?",
            "body": "Hello, account ACC33901 here. Where can I download my GST tax invoice for last month's subscription?",
            "received_at": ts(22.0),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-037",
            "sender_name": "Farhan Akhtar",
            "sender_email": "farhan@mediahouse.in",
            "subject": "Do you ship internationally to UK and Canada?",
            "body": "Could you please tell me if you ship internationally to Canada and the UK, and how long standard shipping takes?",
            "received_at": ts(7.5),
            "demo_status": "NEW",
        },
        {
            "message_uid": "SAMPLE-038",
            "sender_name": "Zoya Khan",
            "sender_email": "zoya.khan@university.edu",
            "subject": "Student discount inquiry",
            "body": "Hello, do you offer student discounts on annual Pro plans? Happy to verify my university ID.",
            "received_at": ts(19.0),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-039",
            "sender_name": "Kabir Bedi",
            "sender_email": "kabir.b@gmail.com",
            "subject": "Change delivery address before shipment",
            "body": "Hi, I placed order ORD61882 an hour ago. Can I change the delivery address before shipment?",
            "received_at": ts(1.1),
            "demo_status": "NEW",
        },
        {
            "message_uid": "SAMPLE-040",
            "sender_name": "Simran Kaur",
            "sender_email": "simran.kaur@chandigarh.in",
            "subject": "Warranty period inquiry",
            "body": "Please provide details on the standard warranty period for laptops purchased on your store.",
            "received_at": ts(15.5),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-041",
            "sender_name": "Varun Dhawan",
            "sender_email": "varun.d@agency.in",
            "subject": "API documentation link",
            "body": "Is there a developer portal where I can read the REST API documentation before upgrading?",
            "received_at": ts(9.5),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-042",
            "sender_name": "Aditi Sharma",
            "sender_email": "aditi.sharma@gmail.com",
            "subject": "Amazing customer experience!",
            "body": "Thank you so much for resolving my replacement so promptly. Excellent and friendly service!",
            "received_at": ts(4.8),
            "demo_status": "RESOLVED",
        },

        # --- Spam Messages (filtered cleanly from active tickets) ---
        {
            "message_uid": "SAMPLE-043",
            "sender_name": "Prize Desk",
            "sender_email": "winner@lucky-prizes-now.biz",
            "subject": "Congratulations! You won a free prize!",
            "body": "Congratulations! You won a free prize worth $5,000. Click here immediately to claim your lottery gift card before midnight!",
            "received_at": ts(24.0),
        },
        {
            "message_uid": "SAMPLE-044",
            "sender_name": "Crypto VIP",
            "sender_email": "signals@crypto-double.xyz",
            "subject": "Double your Bitcoin overnight!",
            "body": "Urgent crypto investment opportunity! Double your bitcoin in 24 hours with zero risk. Join our VIP telegram and click here.",
            "received_at": ts(18.0),
        },
        {
            "message_uid": "SAMPLE-045",
            "sender_name": "SEO Agency",
            "sender_email": "growth@toprankseo.info",
            "subject": "Boost your website SEO rank #1 on Google",
            "body": "Guaranteed #1 Google SEO rank in 7 days! Limited time offer, act now for 90% off backlink packages.",
            "received_at": ts(14.0),
        },
        {
            "message_uid": "SAMPLE-046",
            "sender_name": "Remote Jobs",
            "sender_email": "hr@fastcash-home.net",
            "subject": "Earn $5000 weekly working from home",
            "body": "No experience needed! Earn $5000 weekly working from home. Click here to claim your starter bonus.",
            "received_at": ts(9.0),
        },
        {
            "message_uid": "SAMPLE-047",
            "sender_name": "Casino Royale",
            "sender_email": "bonus@spinjackpot.io",
            "subject": "Claim 200 free casino spins now",
            "body": "Winner alert! Free casino spins and huge jackpot waiting for you. Click here to unlock your surprise cash prize.",
            "received_at": ts(5.5),
        },
        {
            "message_uid": "SAMPLE-048",
            "sender_name": "Luxury Watches",
            "sender_email": "deals@replicawatches.shop",
            "subject": "90% OFF Luxury Watches Clearance Sale",
            "body": "Act now! 90 percent off luxury replica watches clearance sale, limited time offer, click here today.",
            "received_at": ts(2.8),
        },

        # --- Additional Realistic Cases & Follow-ups (Total = 54 emails) ---
        {
            "message_uid": "SAMPLE-049",
            "sender_name": "Rajesh Khanna",
            "sender_email": "rajesh.khanna@logisticspro.in",
            "subject": "Order ORD99412 delivery delayed by 4 days",
            "body": "Hello, I am Rajesh Khanna. My order ORD99412 was supposed to arrive four days ago and the tracking has not updated.",
            "received_at": ts(40.0),  # Approaching 48h general inquiry SLA (40/48 = 83%)
            "demo_status": "TICKET CREATED",
        },
        {
            "message_uid": "SAMPLE-050",
            "sender_name": "Rajesh Khanna",
            "sender_email": "rajesh.khanna@logisticspro.in",
            "subject": "Following up on ORD99412 delivery",
            "body": "Still waiting for an update on order ORD99412 delivery status.",
            "received_at": ts(6.0),
        },
        {
            "message_uid": "SAMPLE-051",
            "sender_name": "Swati Mishra",
            "sender_email": "swati.mishra@gmail.com",
            "subject": "App crashes on checkout screen",
            "body": "Hi, my name is Swati. Whenever I tap Pay Now, the Android app crashes immediately. Please fix this bug before the sale ends.",
            "received_at": ts(3.8),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-052",
            "sender_name": "Tarun Gill",
            "sender_email": "tarun.gill@corp.co",
            "subject": "Duplicate billing on corporate card",
            "body": "Hello, I am Tarun Gill (Account ACC44890). Our corporate card was charged twice this month. Please reverse the extra charge.",
            "received_at": ts(11.5),
            "demo_status": "TICKET CREATED",
        },
        {
            "message_uid": "SAMPLE-053",
            "sender_name": "Bhavna Chawla",
            "sender_email": "bhavna.c@retail.in",
            "subject": "Upgrade subscription tier question",
            "body": "Can I upgrade my current Starter plan to Business mid-month? Account ACC67102.",
            "received_at": ts(10.5),
            "demo_status": "DRAFT READY",
        },
        {
            "message_uid": "SAMPLE-054",
            "sender_name": "Omkar Sawant",
            "sender_email": "omkar.s@mumbai.in",
            "subject": "Requesting refund for damaged headphones ORD22190",
            "body": "Hello, I am Omkar. Order ORD22190 arrived with broken earcups. Very disappointed with the packaging. Requesting a full refund.",
            "received_at": ts(21.0),
            "demo_status": "NEW",
        },
    ]

    return records
