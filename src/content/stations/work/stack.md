---
band: work
key: STACK
freq: 95.4
title: Laravel and React, in Elancer
layout: list
image: ../../../assets/stations/work/stack/logos.png
imageAlt: The Laravel and React logos.
logo: ../../../assets/stations/work/stack/logos-led.png
kicker: WORK · STACK
lede: What I built into Elancer, and where to find it in the code.
# Each row was checked against Elancer's public source (2026-12-01) and links to the file that shows it.
facts:
  - label: Fortify
    value: Two-factor sign-in and passkeys
    href: https://github.com/ahmedMhamdan/Elancer/blob/main/config/fortify.php
  - label: Socialite
    value: Sign-in with Google or GitHub
    href: https://github.com/ahmedMhamdan/Elancer/blob/main/app/Actions/Auth/SocialProviders.php
  - label: Sanctum
    value: A token API where every route names the one ability it needs
    href: https://github.com/ahmedMhamdan/Elancer/blob/main/routes/api.php
  - label: Laravel MCP
    value: An MCP server, so members' own AI agents can find work and draft proposals
    href: https://github.com/ahmedMhamdan/Elancer/blob/main/app/Mcp/Servers/ElancerServer.php
  - label: Reverb, Echo
    value: Live updates on each member's own private channel
    href: https://github.com/ahmedMhamdan/Elancer/blob/main/app/Events/WorkspaceSignal.php
  - label: Stripe
    value: Signed payment webhooks that never trust the payload
    href: https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Controllers/PaymentWebhookController.php
  - label: React, Inertia
    value: Pages in React 19 and TypeScript, in English and Arabic
    href: https://github.com/ahmedMhamdan/Elancer/tree/main/resources/js/pages
  - label: PHPUnit
    value: 69 feature test files
    href: https://github.com/ahmedMhamdan/Elancer/tree/main/tests/Feature
actions:
  - { label: Source, href: 'https://github.com/ahmedMhamdan/Elancer' }
placeholder: true # Ahmed to approve the words
---
