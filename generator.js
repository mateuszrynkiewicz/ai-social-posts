/*
 * AI Social Post Generator - core logic (no build step).
 * Works in the browser (index.html loads it with a plain <script> tag)
 * and in Node (tests / sample generation).
 *
 * One API call: brief (+ optional page URL, fetched by Claude's web_fetch tool)
 * + brand voice + sample posts  ->  structured JSON with posts per platform.
 */
(function (root) {
  "use strict";

  // Platform rules. limit = hard character limit of the post text incl. hashtags.
  const PLATFORMS = {
    facebook: {
      label: "Facebook", limit: 63206, ideal: "40-80 words", hashtags: [0, 3],
      guide: "Conversational, community-oriented. Open with a relatable line, end with a question or a clear call to action. Short paragraphs.",
    },
    instagram: {
      label: "Instagram", limit: 2200, ideal: "60-150 words", hashtags: [3, 5],
      guide: "The first ~125 characters show before 'more' - make them a strong hook. Line breaks for readability, a few emojis if they fit the brand voice. Call to action points to 'link in bio' (links in captions are not clickable).",
    },
    linkedin: {
      label: "LinkedIn", limit: 3000, ideal: "120-250 words", hashtags: [3, 5],
      guide: "Professional but human. The first two lines (~210 characters) appear before 'see more' - lead with an insight, a number or a contrarian point. Short paragraphs, concrete takeaways, no hype.",
    },
    x: {
      label: "X (Twitter)", limit: 280, ideal: "under 260 characters", hashtags: [0, 2],
      guide: "One sharp idea. Every word earns its place. A link counts as 23 characters. No thread unless asked.",
    },
    threads: {
      label: "Threads", limit: 500, ideal: "under 400 characters", hashtags: [0, 1],
      guide: "Casual, conversational, invites replies. Threads supports one topic tag per post.",
    },
  };

  const DEFAULT_MODEL = "claude-opus-5-5";

  function fullText(post) {
    const tags = (post.hashtags || []).map((h) => (h.startsWith("#") ? h : "#" + h));
    return tags.length ? `${post.text.trim()}\n\n${tags.join(" ")}` : post.text.trim();
  }

  // Characters as the platform counts them. X: every link = 23 chars, emoji = 2.
  function charCount(str, platform) {
    if (platform === "x") {
      const noLinks = str.replace(/https?:\/\/\S+/g, "x".repeat(23));
      return [...noLinks].reduce((n, ch) => n + (/\p{Extended_Pictographic}/u.test(ch) ? 2 : 1), 0);
    }
    return [...str].length;
  }

  function measure(p) {
    const full = fullText(p);
    const count = charCount(full, p.platform);
    const limit = PLATFORMS[p.platform].limit;
    return { ...p, full, count, limit, ok: count <= limit };
  }

  function schema(platforms) {
    return {
      type: "object",
      properties: {
        posts: {
          type: "array",
          items: {
            type: "object",
            properties: {
              platform: { type: "string", enum: platforms },
              variant: { type: "integer" },
              angle: { type: "string", description: "3-6 words: the idea behind this variant" },
              text: { type: "string", description: "Post copy WITHOUT hashtags" },
              hashtags: { type: "array", items: { type: "string" } },
            },
            required: ["platform", "variant", "angle", "text", "hashtags"],
            additionalProperties: false,
          },
        },
      },
      required: ["posts"],
      additionalProperties: false,
    };
  }

  function systemPrompt() {
    return [
      "You are a senior social media copywriter. You write ready-to-publish post copy in the client's brand voice.",
      "Rules:",
      "- Match the brand voice notes and the style of the sample posts (sentence length, tone, emoji use, formality). If samples are given, they win over generic best practices.",
      "- Use only facts from the brief, the fetched page or the samples. Never invent prices, statistics, testimonials, dates or claims. If a detail is missing, write around it.",
      "- Each platform gets copy written for that platform - not the same text trimmed.",
      "- Variants of the same platform must use clearly different angles (e.g. problem/benefit, story, tip, question, social proof from the brief).",
      "- Respect every character limit; the limit includes the hashtags, which are appended after a blank line.",
      "- Write in the language of the brief unless told otherwise.",
      "- No generic filler ('In today's fast-paced world', 'Unlock', 'Elevate', 'game-changer').",
    ].join("\n");
  }

  function userPrompt({ brief, url, brandVoice, samples, platforms, variants, language }) {
    const rules = platforms
      .map((p) => {
        const r = PLATFORMS[p];
        return `- ${p} (${r.label}): max ${r.limit} characters, ideal ${r.ideal}, ${r.hashtags[0]}-${r.hashtags[1]} hashtags. ${r.guide}`;
      })
      .join("\n");
    return [
      `<brief>\n${brief.trim()}\n</brief>`,
      url ? `<source_url>${url.trim()}</source_url>\nFetch this page with the web_fetch tool and use it as the main source of facts.` : "",
      brandVoice ? `<brand_voice>\n${brandVoice.trim()}\n</brand_voice>` : "",
      samples ? `<sample_posts>\n${samples.trim()}\n</sample_posts>` : "",
      `Write ${variants} variant(s) for each of these platforms:\n${rules}`,
      language ? `Language: ${language}.` : "",
      "Return the posts in the required JSON format, hashtags without the # sign.",
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  /**
   * @param {object} Anthropic   the SDK's Anthropic class (browser: from esm.sh, Node: from npm)
   * @param {object} opts        { apiKey, model, brief, url, brandVoice, samples, platforms, variants, language, browser }
   * @returns {Promise<{posts: Array, usage: object}>}
   */
  async function generate(Anthropic, opts) {
    const client = new Anthropic({
      apiKey: opts.apiKey,
      // The key is typed in by the user and stays in their own browser (never sent anywhere else).
      dangerouslyAllowBrowser: !!opts.browser,
    });
    const platforms = opts.platforms.filter((p) => PLATFORMS[p]);
    if (!opts.brief || !opts.brief.trim()) throw new Error("The brief is empty.");
    if (!platforms.length) throw new Error("Choose at least one platform.");

    const request = {
      model: opts.model || DEFAULT_MODEL,
      max_tokens: 16000,
      output_config: { effort: "medium", format: { type: "json_schema", schema: schema(platforms) } },
      system: systemPrompt(),
      messages: [{ role: "user", content: userPrompt({ ...opts, platforms, variants: opts.variants || 2 }) }],
    };
    if (opts.url) {
      // max_content_tokens keeps a long page from multiplying the cost of a run
      request.tools = [{ type: "web_fetch_20260209", name: "web_fetch", max_uses: 2, max_content_tokens: 8000 }];
    }

    let response;
    for (let turn = 0; turn < 4; turn++) {           // server tools may pause a long turn
      response = await client.messages.create(request);
      if (response.stop_reason !== "pause_turn") break;
      request.messages = [...request.messages, { role: "assistant", content: response.content }];
    }
    if (response.stop_reason === "refusal") throw new Error("The model declined this request.");
    if (response.stop_reason === "max_tokens") throw new Error("Output was cut off - ask for fewer variants.");

    const usage = [response.usage];
    let posts = parsePosts(response).map(measure);

    // One automatic repair pass for posts that are over a platform limit.
    const over = posts.filter((p) => !p.ok);
    if (over.length) {
      const fix = await client.messages.create({
        model: request.model,
        max_tokens: 8000,
        output_config: { effort: "low", format: { type: "json_schema", schema: schema(platforms) } },
        system: systemPrompt(),
        messages: [{
          role: "user",
          content: "Shorten these posts so each fits its limit (the limit includes the hashtags appended after a blank line). " +
            "Keep the angle, the facts and the voice; cut words, not meaning. Return them in the same JSON format.\n\n" +
            over.map((p) => `platform=${p.platform} variant=${p.variant} limit=${p.limit} current=${p.count}\n${p.full}`).join("\n\n---\n\n"),
        }],
      });
      usage.push(fix.usage);
      const fixed = parsePosts(fix).map(measure);
      posts = posts.map((p) => (p.ok ? p : fixed.find((f) => f.platform === p.platform && f.variant === p.variant) || p));
    }
    return { posts, usage, model: response.model };
  }

  function parsePosts(response) {
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    return JSON.parse(text).posts;
  }

  root.SocialGen = { PLATFORMS, DEFAULT_MODEL, generate, fullText, charCount, measure, schema, systemPrompt, userPrompt };
})(typeof window !== "undefined" ? window : globalThis);
