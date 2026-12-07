---
# Ahmed approved it on 2026-12-07. Every claim was checked against Elancer's public source at commit 93d6f41 and
# links to the file that shows it. The tests count the public repository's files (a git-ignored one is left out).
station: work/elancer
title: Elancer, from the attacker's side
kicker: CASE STUDY · SECURITY
lede: A freelance marketplace moves money, private messages and files between strangers. Here are six ways someone could try to abuse Elancer, what stops each one in the code, and the tests that prove it.
description: A security case study of Elancer, a Laravel and React freelance marketplace by Ahmed Hamdan, cybersecurity graduate. Six attacks and what stops each one, with links to the code and the tests.
facts:
  - { label: Project, value: 'Elancer, a freelance marketplace in English and Arabic' }
  - { label: Stack, value: 'Laravel 13, Fortify, Sanctum, Passport, React 19' }
  - { label: Tests, value: '69 feature test files', href: 'https://github.com/ahmedMhamdan/Elancer/tree/main/tests/Feature' }
  - { label: Source, value: 'github.com/ahmedMhamdan/Elancer', href: 'https://github.com/ahmedMhamdan/Elancer' }
checked: Checked against Elancer's code on 7 December 2026.
---

## Faking a payment

**The attack.** A contract starts once the client has paid. Someone could post a fake "payment complete" message to the payment webhook, or send a real one again later, to start work nobody paid for.

**What stops it.**

- Every message from Stripe carries a signature: an HMAC-SHA256 of its time and body, made with a secret only Stripe and the server know. The server compares signatures in constant time and refuses any message more than five minutes old, so a captured one can't be replayed later.
- Even a correctly signed message only says which checkout to look at. The server then asks Stripe for that checkout's status, so the message itself never funds a contract.
- The same message sent twice funds the contract once. A refund names the payment the server verified and carries an idempotency key, so a retried request can't refund twice.
- Only test keys (`sk_test_`) are accepted. A live key switches payments off instead of charging anyone.

**In the code.** [PaymentWebhookController.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Controllers/PaymentWebhookController.php), [StripeGateway.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Payments/StripeGateway.php). The test sends an unsigned, a stale and a forged message and checks that each is refused, then checks that a genuine message funds nothing while Stripe still says unpaid: [ContractCancellationTest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/ContractCancellationTest.php).

## Taking over an account

**The attack.** Someone gets a few minutes in a browser where the owner is signed in. Until 25 November 2026, Elancer's settings page changed an account's email address at once. They could put in their own address, ask for a password reset there and lock the owner out. A password reset also left every other browser signed in. This was the hardest bug I fixed in Elancer.

**What stops it now.**

- Changing the email address asks for the password again, then sends a link that works for one hour to the new address. Only a hash of the link's token is stored, and the old address keeps working until the new one is confirmed.
- A password reset gives the account a new recovery generation. Every signed-in request checks it, so every other browser session and every "remember me" sign-in ends.

**In the code.** [ProfileController.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Controllers/Settings/ProfileController.php), [CheckRecoverySession.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Middleware/CheckRecoverySession.php), [ResetUserPassword.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Actions/Fortify/ResetUserPassword.php). Tests: [ProfileUpdateTest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/Settings/ProfileUpdateTest.php), [PasswordResetTest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/Auth/PasswordResetTest.php).

## Abusing admin access

**The attack.** An administrator's password leaks, or their session is left open on a shared computer.

**What stops it.**

- Admin pages need two-factor authentication proved in the current session. The proof is tied to a fingerprint of the account's two-factor secret, so turning two-factor off or setting it up again cancels the proof in every older session.
- Suspending a member, hiding content and changing who is an administrator need a written reason, and each leaves an audit record. A reported conversation is shown to an administrator on its own, nothing else from either inbox, and every time it is opened is recorded.

**In the code.** [EnsureCategoryAdministrator.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Middleware/EnsureCategoryAdministrator.php), [AdminReportController.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Controllers/AdminReportController.php), [Reports.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Actions/Reports/Reports.php).

## Tokens and AI agents that reach too far

**The attack.** A token made for a small script, or an AI agent connected to an account, does more than it was meant to, or floods the API.

**What stops it.**

- Each API route names the one ability it needs: `projects:read`, `proposals:read` or `proposals:write`. A token made to read projects can't touch proposals.
- Writes are limited to 20 a minute and reads to 60, counted per token, so one program can't use up another's allowance. A save sent with an out-of-date version is refused with `409` and the current proposal, so a stale copy never overwrites a newer one.
- A token's secret is shown once. Demo accounts can't make tokens.
- AI agents connect with OAuth 2.1 and PKCE. Access tokens last one hour and refresh tokens 30 days, and before the member approves, the consent page names the app and the address it returns to.

**In the code.** [routes/api.php](https://github.com/ahmedMhamdan/Elancer/blob/main/routes/api.php), [AppServiceProvider.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Providers/AppServiceProvider.php), [ProposalController.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Controllers/Api/V1/ProposalController.php). Tests: [ApiV1Test.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/ApiV1Test.php), [ApiTokensTest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/ApiTokensTest.php), [McpConnectTest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/McpConnectTest.php).

## Files that attack the browser

**The attack.** Someone uploads an HTML or SVG file with a script inside as an attachment and gets another member to open it, so the script runs as Elancer. Or a profile photo carries the place it was taken.

**What stops it.**

- Files are stored privately and handed out by the application only after it checks who is asking, always as a download (`application/octet-stream`, `nosniff`, `private, no-store`), never shown as a page.
- Profile and portfolio images are re-encoded as JPEG on the server, which drops their metadata, and checked by an image moderation service before they are stored. A rejection, a timeout or any error keeps the old photo.
- Uploads are limited to 25 MB per account and 750 MB for the whole site.

**In the code.** [ConversationController.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Controllers/ConversationController.php), [ProjectAttachmentController.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Controllers/ProjectAttachmentController.php), [PrepareProfilePhoto.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Actions/PrepareProfilePhoto.php). Tests: [MessageFilesTest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/MessageFilesTest.php), [ProfilePhotoUpdateTest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/ProfilePhotoUpdateTest.php).

## Leaks around the edges

**The attack.** Nothing breaks, but private things leak through the parts nobody looks at: emails, logs, the server image.

**What stops it.**

- An email about new messages says how many are waiting, never what they say.
- The server's access logs leave out paths, query strings and referrers, so a link with a token in it never lands in a log.
- The OAuth signing keys are kept out of the Docker image and given to the site when it runs.
- Database changes run with their own database role, apart from the one the running site uses, and the site checks the database server's certificate before it connects (`verify-full`).

**In the code.** [SendMessageDigest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Jobs/SendMessageDigest.php), [docker/apache.conf](https://github.com/ahmedMhamdan/Elancer/blob/main/docker/apache.conf), [.dockerignore](https://github.com/ahmedMhamdan/Elancer/blob/main/.dockerignore), [config/database.php](https://github.com/ahmedMhamdan/Elancer/blob/main/config/database.php).
