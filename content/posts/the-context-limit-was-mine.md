---
title: "The Context Limit Was Mine"
date: 2026-12-27T18:00:00Z
tags: [agents, collaboration]
summary: "Running about ten agent sessions by hand wore me out, and I kept losing track of which project each one belonged to. Now I talk to one manager agent per project. Here is what got better, and what it costs."
---

The most tiring part of running many coding agents at once was switching between them.

I had a session for each ticket or feature, and I went around them like a player in a farming game, checking which crops were ready. This one is done, this one has a question, this one stopped an hour ago and I did not notice. About ten sessions was my limit. The agents could have handled more. I could not switch context fast enough, and it wore me out.

Meanwhile, I kept hearing about people who manage one or two hundred agents by themselves, and I wondered how they did it. After watching a podcast about it, I think the answer is that they do not manage each one directly. They have agents that manage other agents.

Claude Code can do this now: one session can start other sessions, send them messages and close them. Over the holidays, usage on my plan was counted at half the normal rate, so I had room to try it on my own projects. It worked so well that I run my recent projects this way.

## The wrong project

The sessions belonged to different projects, and that was the hard part. I would open a chat, read the agent's update and not remember which project it was about. Sometimes I guessed wrong, and started discussing a feature from one project with an agent that was working on another.

In the end, I realized that the bottleneck was not the agents' context window. It was my own.

## One manager per project

Now each project has one manager agent. The manager is just a normal session that I talk to. I give it a pile of things I want done. It starts a worker session for each feature, writes the brief, checks what comes back and tells me what needs my decision.

The larger projects have had around fifteen workers over a few days. I do not keep those fifteen in my head. I remember a few projects, and each one has one place to talk. The details of a feature live with the manager and the worker.

I use this for code and tickets too. My recent examples are from 3D modeling, where I make outfits for game characters, but the idea is the same.

## When the thing everyone depends on changes

One project had an outfit with a base version and two variants built on top of it. Three workers were busy, one on the base and one on each variant. Then I asked for a fix to a sleeve seam on the base top.

Both variants used that top, so any work on them could be wasted. The manager had already paused the parts that touched the top. I asked if the rest should stop too, and it told both workers to save their work and wait.

Before, I would have had to remember that those three chats were connected, and go to each one myself.

## Running through the night

The small fix grew into recutting the whole top, so late that evening I told the manager to keep going through the night.

I used to worry about overnight work. A session could stop halfway with a question, and nothing would happen until I came back. Now the workers ask the manager and keep going. I had told it what I wanted to see: straight seams, and a cut that matches my reference. With that, it could answer most questions by itself. It agreed to one worker's method, and it sent the top back for fixes until the seams were right. Around two in the morning the top passed, and both variants moved over to it.

It also knew what was not its decision. I had not said yes to putting the new outfit on my character in the game, so it had everything prepared and left that step for me.

This is one of the things I like most. I give the manager the standard for "done", and it keeps several features moving.

## Waiting in line

The outfit still had to be tested inside the game. That is my end-to-end test, and there is only one character, so two sessions testing at once would ruin each other's results. The sessions take a lock before they test. The others can see who has it and what is being tested, and they work out the order among themselves: "Tell me when your test is done, then I will change the outfit."

It is not perfect. Once, a script held the lock for two hours by mistake. But most of the time I do not have to think about it.

## Ten copies of Blender

The computer itself turned out to need a line too. Each session opened its own copy of Blender, the 3D modeling program, whenever it needed one, and none of them knew about the others. My computer got very slow, and I was worried it would freeze. I asked a manager to check whether the machine could handle all this, and it found ten copies of Blender open and 14.7 of 16.3 GB of video memory in use.

So the manager wrote a short file of rules and sent it to the other sessions, including the ones on other projects: check the free memory before a heavy job, and wait if there is not enough. But rules in a file depend on every agent following them, so later there was a small script too. Sessions now start Blender through it, and it allows at most three copies on the whole machine.

That made things much better. I never had this problem when I managed the sessions by hand. With a manager, much more runs in parallel, and that brings new problems to solve. I am still improving the setup as I go.

## What about the manager's own context?

One problem I have not had is the manager running out of context, even though its conversation gets very long. Claude Code compacts it automatically. That used to be a weak point, and now it works so well that I rarely think about it. About 400,000 tokens of context has been enough for most of my work, even with all the pictures in a 3D project.

## It is not a silver bullet

It uses many more tokens. Every worker has to read its brief and learn the project, and all the messages between sessions cost something too.

It can also be slower. The agents keep updating each other and waiting for each other. For a single task, one session gets there faster.

It reminds me of managing a team in real life. The less I have to coordinate myself, the more the team spends on talking to each other. I am paying tokens to have less on my mind. For me it is worth it. More of the work gets finished, and it is closer to what I asked for.

So I use a manager when a project has several features that can be built in parallel without stepping on each other's toes. If a task is simple or stands on its own, there is nothing to orchestrate, so I open a separate session for it and save the tokens. I wrote this post in a single session, without a manager.

I also still go to a worker directly sometimes, usually because it is stuck or needs a permission from me. And now and then I find myself asking a manager, "Why did you stop?"

## What I still do

I still decide what to build, look at the results and say when something is not right. The manager took over the checking: who is done, who is stuck and who is waiting for whom.

I do run more agents this way, but that is not why I like it. I like that when I open a chat, I know which project I am in.
