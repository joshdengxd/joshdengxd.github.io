---
title: "Learning Top-Down With AI: Two Notes From This Week"
date: 2026-11-30T18:00:00Z
tags: [learning, ai]
summary: "Making clothes for a game character taught me two ways to learn with AI: start with a problem I care about, and ask for a simpler explanation when I get stuck."
---

This week I watched [a video about how to learn with AI](https://www.youtube.com/watch?v=vq5WhoPCWQ8). I found a lot of the ideas helpful, but two in particular stuck with me because they matched my own experience learning something new.

## Start with a problem

The first idea was about the order we learn things in. Most courses work from the bottom up: you learn the basics, practice them, and eventually get to use them to solve a problem. With AI, you can work from the top down. You start with a problem you actually want to solve. When you get stuck, you can ask AI about that exact step. By the time you get to the underlying concept, you already know why it matters.

I got to try this for myself with 3D modeling. I’m a programmer, and when I started, I knew next to nothing about making 3D models. I was curious about it, and I wanted to see how quickly AI could help me learn something completely new to me. Early on, I used AI to help me make a garment for a game character.

When I looked at clothes other people had made for game characters, I could see the weave of the fabric, little dents, and raised lines. I wanted my garment to have that same texture. But if I modeled every little ridge, how many polygons would that take? And if I left those details out, what would make it look like cloth? That was the question I took to AI.

The AI started by explaining surface normals and physically based rendering (PBR). I still had a question: how do people who make clothes for games actually do this? It walked me through a common workflow. You start by creating a high-poly model of the garment with all the detail you want, then make a low-poly version for the game. In a tool like Substance Painter, you bake some of the high-poly model’s surface details into a normal map for the low-poly model. That map changes how the surface is shaded, so a tiny crease can catch the light without needing extra polygons for the crease itself.

If I’d come across normal maps in a course, I probably would’ve wondered what I was supposed to do with one. By the time AI explained them to me, I had a use in mind. I wanted those little creases to show up on my character’s clothes. That’s what I liked about learning from the top down. Just trying to make one garment gave me a question I wouldn’t even have known to ask.

I kept asking AI how PBR materials worked, how a normal map fit into a material, and what ambient occlusion actually did. I wanted to keep going because I could connect each answer back to the garment I was trying to make. I noticed how much I’d learned later, when I could follow what other people were saying about game materials.

## Ask for an explanation I can picture

The interview also reminded me of a problem I’ve had since I first started using AI. I’ll ask it to explain a complicated idea, and the answer comes back with three unfamiliar terms and an idea that’s even harder to understand. Then I’m several follow-up questions in, still trying to make sense of the first answer. That’s where ELI5 (Explain Like I’m Five) comes in. It helps me grasp the main idea quickly, even when the topic is complex. Once I understand that much, it’s easier to tell which details I want to ask about next.

In the Substance Painter tutorials I watched, people painted directly on the 3D model. That part made sense to me. What confused me was everything they did beforehand to unwrap the UVs. It looked tedious, and everyone seemed to have their own way of doing it. If I could paint right on the model, what was all that work for?

At the time, I asked AI to explain UV unwrapping like I was five. What made it click for me was picturing a paper box. Fold it up and you have a 3D shape. Open it along a few edges and you can lay it flat. A mark you drew on the lid is still there, and you can point to its exact spot on the flat sheet. UV unwrapping gives the surface of my model a flat layout like that. Each connected piece in that layout is called a UV island. Now the Substance Painter tutorials made sense to me. I could paint directly on the 3D model because the UV map told the software exactly where to put each brushstroke on the flat texture.

Once I understood why I needed UVs, I could ask better questions. What makes a good UV layout? Why do some parts of a texture look stretched or distorted? Where should I put the seams? That simple explanation helped me see what I still didn’t know. I could bring those questions back to AI one at a time, which made learning the rest much faster.

With AI’s help, I feel less pressure to chase every shiny new technology. I can pick a problem I care about, start building, and learn what I need along the way. That’s what excites me about learning from the top down. I’m more motivated to figure something out when it moves my project forward, and I remember it better because I put it to use right away. So the next time I’m deciding what to learn, I want to start with two questions:

**What problem do I want to solve? What do I want to build to solve it?**
