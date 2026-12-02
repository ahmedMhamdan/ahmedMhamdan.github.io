---
band: security
key: RESEARCH
freq: 98.0
title: Research
layout: projects
kicker: SECURITY · RESEARCH
placeholder: true # Ahmed to approve the words
# Ahmed, 2026-12-02: the review is finished and its PDF goes online (public/papers/); the graduation project
# is in progress (proposal stage, from his project folder on 2026-12-01). Nothing here claims a result.
projects:
  - status: Finished
    done: true
    title: AI-assisted SQLi and XSS detection
    formal: 'AI-Assisted and Hybrid Detection of SQL Injection and Cross-Site Scripting in Web Applications: A Structured Systematic Thematic Review'
    text: We reviewed 30 studies from 2021 to 2025 that find SQL injection and cross-site scripting with machine learning, code analysis, scanners and fuzzing. High accuracy on one dataset says little about real applications, so the review sets out six measurable directions.
    facts:
      - { label: Type, value: Systematic review }
      - { label: Team, value: Three authors }
    link: { label: Read the study (PDF), href: /papers/ai-assisted-sqli-xss-detection.pdf }
  - status: In progress
    title: My graduation project
    formal: Hybrid Fusion of Rule-Based and Machine-Learning Checks for Poisoning-Resilient Updates of an SSF-Based Continual-Learning Network Intrusion Detection System, with LLM-Generated SOC Reports
    text: An intrusion detector that keeps learning from traffic can be poisoned a little at a time. We're designing a check on each update it learns. Rule-based tests and a machine-learning risk score are fused into one decision, and a small language model writes a SOC-style report on it.
    facts:
      - { label: Type, value: Graduation project }
      - { label: Team, value: Four students }
---
