import type { EmailCategory, SentimentLabel, UrgencyLevel } from '../../shared/types.ts';

export interface GeneratedDraft {
  subjectLine: string;
  body: string;
  groundedNotes: string[];
}

/**
 * Generates a grounded, editable customer support reply draft tailored to category,
 * sentiment, extracted details, and thread follow-up history.
 *
 * Safety rules strictly enforced:
 * - Never fabricates order or shipping status.
 * - Never claims a refund has already been processed.
 * - Never makes unauthorized financial or compensation commitments.
 */
export function generateReplyDraft(params: {
  customerName: string;
  ticketCode: string;
  subject: string;
  category: EmailCategory;
  sentiment: SentimentLabel;
  urgency: UrgencyLevel;
  orderId: string;
  accountId: string;
  issueSummary: string;
  requestedAction: string;
  emailCount: number;
  routingQueue: string;
}): GeneratedDraft {
  const {
    customerName,
    ticketCode,
    subject,
    category,
    sentiment,
    urgency,
    orderId,
    accountId,
    issueSummary,
    requestedAction,
    emailCount,
    routingQueue,
  } = params;

  const greetingName =
    customerName && customerName !== 'Not Provided'
      ? customerName.split(/\s+/)[0]
      : 'Customer';

  const cleanSubject = subject.replace(/^re:\s*/i, '').trim();
  const subjectLine = `Re: ${cleanSubject} [${ticketCode}]`;

  const referenceParts: string[] = [];
  if (orderId !== 'Not Provided') referenceParts.push(`Order ID ${orderId}`);
  if (accountId !== 'Not Provided') referenceParts.push(`Account ID ${accountId}`);
  const refClause =
    referenceParts.length > 0 ? ` regarding ${referenceParts.join(' and ')}` : '';

  const groundedNotes: string[] = [
    'No fabricated order or shipment statuses included.',
    'No unverified refund confirmation or unauthorized financial commitment made.',
  ];

  let opening = '';
  if (emailCount > 1) {
    opening = `Thank you for following up with us${refClause}. We sincerely apologize for the delay in getting back to you and understand how frustrating it is to wait for an update.`;
    groundedNotes.push(`Acknowledges ${emailCount} messages in the unified customer thread.`);
  } else if (sentiment === 'Negative') {
    opening = `We sincerely apologize for the inconvenience you have experienced${refClause}.`;
    groundedNotes.push('Empathy opening adapted for Negative customer sentiment.');
  } else if (sentiment === 'Positive') {
    opening = `Thank you for reaching out and for your kind words about our team${refClause}.`;
    groundedNotes.push('Appreciative opening adapted for Positive customer sentiment.');
  } else {
    opening = `Thank you for contacting our support team${refClause}.`;
  }

  let bodyCore = '';
  let nextSteps = '';

  if (category === 'REFUND REQUEST') {
    bodyCore = `We have logged your refund-related request under reference ${ticketCode} and routed it to our ${routingQueue}. Our billing specialists are currently reviewing the transaction details you shared (${issueSummary}).`;
    if (requestedAction === 'Replacement') {
      nextSteps = `Once our team verifies the item condition and order record${orderId !== 'Not Provided' ? ` for ${orderId}` : ''}, we will confirm the next steps for your replacement request and provide return instructions if needed.`;
    } else {
      nextSteps = `Please note that our team is verifying the payment and order records before confirming eligibility. We will follow up directly on this thread as soon as the review is complete.`;
    }
    groundedNotes.push('Deferred refund confirmation until billing verification completes.');
  } else if (category === 'BUG REPORT') {
    const priorityNote =
      urgency === 'CRITICAL'
        ? 'Because of the high operational impact reported, this issue has been prioritized for immediate engineering triage.'
        : 'Our technical support engineering team is reviewing the symptoms you described.';
    bodyCore = `We have recorded your technical report under ticket ${ticketCode} (${issueSummary}). ${priorityNote}`;
    nextSteps = `If you have any additional details—such as the browser/app version, approximate timestamp, or a screenshot of the error message—please reply to this thread so our engineers can accelerate the diagnosis.`;
    groundedNotes.push(`Aligned with ${urgency} technical triage workflow.`);
  } else if (category === 'SPAM') {
    bodyCore = `This message has been flagged as unsolicited promotional content under quarantine record ${ticketCode}. No customer action or response is required unless manually reclassified by an operator.`;
    nextSteps = `Do not send this draft unless you have verified that this is a legitimate customer inquiry.`;
    groundedNotes.push('Quarantine notice — review before sending.');
  } else {
    bodyCore = `We have received your inquiry under ticket ${ticketCode} regarding: ${issueSummary}`;
    nextSteps = `A member of our ${routingQueue} is reviewing your question and will share accurate, verified details with you shortly. Please reply directly to this message if you would like to add any extra context.`;
  }

  const body = `Hello ${greetingName},\n\n${opening}\n\n${bodyCore}\n\n${nextSteps}\n\nThank you for your patience.\n\nCustomer Support Team\nReference: ${ticketCode}`;

  return {
    subjectLine,
    body,
    groundedNotes,
  };
}
