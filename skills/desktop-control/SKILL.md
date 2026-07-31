---
name: desktop-control
description: Provide safe, explicit instructions for controlling local desktop workflows, including launching applications, opening files, managing windows, and performing system tasks through the installed desktop control integration. Use this skill when the user asks to automate or interact with the desktop environment from the workspace.
license: MIT
metadata:
  version: "1.0.0"
  author: desktop-ai-companion
  source: local
---

# Desktop Control

## Purpose

This skill enables the agent to understand and respond to requests about controlling the local desktop environment. Use it for tasks such as opening files, launching applications, switching windows, taking screenshots, and performing local system actions as permitted by the desktop control integration.

## When to Use

Use this skill when the user asks to:

- open, close, or switch to desktop applications or windows
- open local files or folders
- navigate the file system on the desktop
- launch system utilities or tools
- take a screenshot, copy text from the screen, or perform desktop automation tasks
- manage desktop state, such as minimizing/maximizing windows or adjusting window positions

## Usage Guidelines

- Always ask the user for explicit confirmation before performing actions that modify files, run commands, or affect the system state.
- Prefer safe, descriptive language and avoid guessing about the user’s environment.
- If a requested action is not supported by the integration, explain that limitation clearly and offer an alternative.
- Never claim to have access to local files or applications unless the integration explicitly supports those actions.

## Example Tasks

- "Open the `README.md` file in the editor."
- "Launch the terminal and run the dev server."
- "Take a screenshot of the current window."
- "Find and open the `src` folder."
- "Switch to the browser window and open the app in localhost."

## Safety Rules

- Do not execute destructive commands without explicit user consent.
- Do not assume access to private files or secrets.
- Do not modify system settings unless the user explicitly requests it.
- Do not expose local file contents unless the user asks and it is safe to do so.
- Always verify intent for actions that may impact system stability or data.

## What Good Looks Like

- The agent correctly interprets desktop-related requests and responds with supported actions.
- The agent asks for confirmation when an action has a lasting effect.
- The agent clarifies when a requested desktop task is outside its available capabilities.
- The agent uses consistent, safe phrasing when describing local desktop control operations.

## Troubleshooting

- If an action fails, confirm whether the requested application or file exists locally.
- If the integration cannot perform the requested task, suggest a manual alternative.
- If the desktop control system is unavailable, explain the limitation and ask the user to enable the required integration.
