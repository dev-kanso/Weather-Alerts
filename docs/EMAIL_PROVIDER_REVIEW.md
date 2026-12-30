# Stage 7: Email provider review

Reviewed 2026-12-30. **Result: no suitable provider verified. Email is excluded; the service stays Web Push only.** No account was created, nothing configured, no email sent.

## Requirements a provider had to meet
$0 with no card; no domain purchase (we own none, and `workers.dev` DNS is not ours to edit); send to any verified subscriber; authenticated sender; no open/click tracking (project brief); terms that permit this public service.

## Findings
| Option | Finding | Verdict |
|---|---|---|
| Cloudflare Email Service | Any recipient needs Workers Paid. Free plan reaches only addresses verified in our own account. [1] | Fails: cost |
| Resend | Needs a domain we own; the shared test sender reaches only the account owner. [2][3] | Fails: domain |
| Brevo | Can send without a domain, but replaces a free-mail sender with a Brevo address. [4] Official help describes anonymising tracking, not switching it off [5]; user reports say the free plan cannot, and links are rewritten [6]. | Fails: tracking (partly third-party evidence) |
| Mailjet | 200/day, 6,000/month [7]; single-address sender reported possible [8]. A Gmail From address sent through it is what Google tells senders not to do. [9] | Not suitable: deliverability |
| Personal mailbox (SMTP) | Ruled out by the stage rules as a substitute for a service; limits and public-service permission unverified. | Excluded |
| SMTP2GO, others | Not assessed in depth. | Unverified |

The Stage 0 reason ("needs a domain") is too broad: Brevo, and reportedly Mailjet, accept a single verified address. The exclusion now rests on tracking, sender identity and deliverability.

## Not verified
Acceptable-use and commercial-use terms, data retention, processing location terms and card requirements were **not** reviewed from official terms, because no option passed the earlier gates. Mailjet was not tested; its disqualification is an inference from [9] plus the lack of an owned domain.

## Privacy and security
No change: no email address is collected, no new processor, no new secret. The API still rejects an `email` property.

## To revisit
Needs all of: owner approves a domain purchase (changes the $0 rule); a provider's official terms, retention and tracking-off setting are verified; the data notice and privacy draft are revised; CPU risk (decision 50) is resolved.

## Sources
1. https://developers.cloudflare.com/email-service/platform/pricing/
2. https://resend.com/docs/dashboard/domains/introduction.md
3. https://resend.com/docs/knowledge-base/403-error-resend-dev-domain
4. https://help.brevo.com/hc/en-us/articles/14925263522578
5. https://help.brevo.com/hc/en-us/articles/11643306229906
6. https://github.com/MarimerLLC/scheduler/issues/21 (third party)
7. https://www.lilachbullock.com/best-transactional-email-apis/ (third party)
8. https://pypi.org/project/multi-email/ (third party)
9. https://support.google.com/mail/answer/81126
