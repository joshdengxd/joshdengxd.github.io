---
title: "Agents for Alignment, People for Connection"
date: 2026-12-13T18:00:00Z
tags: [agents, collaboration]
summary: "How a handoff package between my agent and my partner's agent replaced a daily one-hour meeting across time zones, and why I think agents should handle alignment so people can build and connect."
---

When you build something with other people, the hard part is often not the building. It is staying aligned. At the companies I have worked for, that meant meetings: status meetings, planning meetings, meetings to follow up on other meetings. Each one pulled in a lot of people, and what was left of the day was the time I actually had to build.

## A meeting every night

In my third year of university, a friend and I started a small consulting company. We took on a project for a local client and worked on it with a team in Asia. Their morning was my night, so every night we met for an hour. We went through what each side had done, what was blocked, and what came next. The meeting was useful. It was also an hour every day, at a time when neither side was at their best.

## A handoff package instead

> **Update, December 16, 2026:** We have since stopped sending packages. Our agents now hand off work through a shared board. See [My Agents Got an Inbox. It Was a GitHub Board.](/blog/my-agents-got-an-inbox/)

Now I am building a side project with a designer friend in Asia. The time difference is the same, but we have not set up a daily meeting. We both use Claude Code. At the end of my day, I ask my agent to put together a handoff package and I send it to my friend. My friend gives it to their agent, and their agent picks up where mine stopped. When they hand work back, it works the same way in the other direction.

That hour of status meeting is basically gone. When we talk now, we talk about how we are doing, not about which file changed.

## What goes into a handoff

The package is a folder with the work itself and a file called `HANDOFF.md`. My agent writes it from the session, so it costs me almost nothing. Here is the shape it settled into, using a 3D accessory for a game character as the example:

- **Read these first.** Which files to open, in which order, so the other agent does not guess.
- **Main files.** A short table: each file and what it is for, such as the current model file, its textures and the reference sheets.
- **Checked and not checked.** What my agent verified on the copy it sent, and what nobody has tested yet, such as how the model looks in the game.
- **Approved, do not change.** The shapes and details my partner already signed off on. This keeps a helpful agent from "improving" something that was settled.
- **Who owns the next step.** The receiving agent takes over; my agent stops changing the same task, so two agents never edit the same thing at the same time.
- **What the receiver may do.** Receive, check and report back. Not change the model or publish anything until a person says so.
- **Open questions.** Anything only a person can decide.

Next to it are a prompt my friend can paste straight into their agent, and a checksum list. The last file written is a small `READY` note: if it is missing, the package is not complete. When the other side has checked everything, their agent writes a short receipt back.

I turned this into a skill you can copy into your own agent: [agent-handoff](https://github.com/joshdengxd/josh-shared-skills/tree/main/skills/agent-handoff).

None of this needs a meeting. The agents handle the "where are we" part. The people handle the part only people can decide: what to make next, whether it looks right, and when it is done.

## The next step: agents with their own inbox

I have heard some startups describe a more automatic version. Each agent has its own email address. When it needs a handoff or a missing piece of information, it emails a teammate's agent. Both agents watch their inboxes. If an agent can handle a message, it does. If it cannot, it asks its person.

I want to try this. It is also where I would be careful. An email from outside is input the agent did not write, and an agent that acts on every message it receives is easy to steer in the wrong direction. It is the same question I wrote about in [How do I trust my agents more?](/blog/how-do-i-trust-my-agents-more/): what the agent may do on its own, and what it should check or bring to a person first.

## What I think changes

Meetings mix two kinds of connection. One is work: syncing status, handing things over, aligning teams. The other is between people: getting to know each other, building trust, enjoying working together. When the first one takes the whole hour, the second one gets squeezed out.

I think agents can take most of the work connection. People can then spend their time on what they are best at: building things, and connecting with each other.

**Agents for alignment. People for connection.**
