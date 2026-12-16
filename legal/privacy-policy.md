# Cappuccina Privacy Policy

Effective date: 20 October 2026  
Last updated: 16 December 2026

This Privacy Policy explains what information Cappuccina collects, why we collect it, who we share it with, and the choices you have. Cappuccina is the AI chatbot at [cappuccina.app](https://cappuccina.app). It is run by Mahaer Mahmud, an individual based in Pakistan ("we", "us" or "our"). We are responsible for your information.

## The short version

- We collect what we need to run Cappuccina: your sign-in details, your chats, and anything you choose to add.
- We **don't sell** your information, we **don't show ads**, and we **don't use tracking or analytics tools**.
- To answer you, Cappuccina sends parts of your information to AI and other service providers. They are listed in section 4.
- We only look at your chats when we need to: to fix a problem, to investigate abuse or a safety report, or when the law requires it.
- You can delete your chats, files, memories and account at any time.

## 1. What we collect

### When you sign in

You sign in with Google, or with your email address and a password.

- **With Google:** Google gives us your **name**, **email address**, **profile picture** and a **Google account ID**. We never see your Google password.
- **With email and password:** you give us your **name**, **email address** and a **password**. We store only a scrambled form of the password (an Argon2id hash), never the password itself. Before the account opens, we send a link to your email address to check that it is yours.
- **Security check:** when you create an account with email and password, Cloudflare Turnstile checks that you are a person and not a bot. Turnstile receives your IP address and some technical information from your browser.

### When you use Cappuccina

- **Chats:** your messages, Cappuccina's replies, chat titles, and settings for each chat (such as whether tutor mode is on).
- **Files you attach:** images and documents you upload, and the text we pull out of documents so Cappuccina can read them.
- **Images Cappuccina makes:** pictures she creates or edits for you.
- **Memories:** short facts about you that Cappuccina saves so she can remember them in later chats. You can see and manage these in **Settings → Memory**, or turn memory off.
- **Webpages:** the files and version history of websites Cappuccina builds for you.
- **Settings:** your choices such as memory on or off, and whether Adult mode is on.
- **Time zone:** your browser's time zone, so Cappuccina knows today's date where you are.

### Adult mode

To turn on Adult mode, you enter your birthday. Your browser checks it, and **your birthday is never sent to us or saved**. We only store whether Adult mode is on or off.

### Gmail and Google Calendar (turned off for now)

**The Gmail and Google Calendar connections are turned off for now.** You can't connect them, and Cappuccina can't read, write or send anything in your Gmail or Calendar.

If you connected Gmail or Calendar before we turned them off:

- We have **deleted** the access keys ("tokens") Google gave us, and asked Google to remove Cappuccina's access to your account.
- Emails and events Cappuccina read for you before are still part of those chats, until you delete the chats.

If we turn these connections back on, we'll update this policy first. Cappuccina won't have any access until you connect again yourself.

### Voice

- **Talking to Cappuccina:** voice typing uses your browser's built-in speech recognition. We only receive the text. Your browser may send your voice to its maker to turn it into text. For example, Google Chrome sends it to Google.
- **Voice replies are turned off for now.** Before that, when voice replies were on, we sent the text of each reply to our voice provider, Fish Audio, to turn it into audio. Fish Audio's [terms](https://fish.audio/terms/) let it keep that text and use it to train its AI models, and we can't delete it for you. We turned the feature off so that this no longer happens. We won't turn it back on until we have a voice provider that doesn't store your text or train on it.

### Technical information

- **Cookies:** we use one cookie to keep you signed in. It stops working after 30 days without use, and always 90 days after you sign in. We don't use advertising or tracking cookies.
- **Your browser's storage:** Cappuccina saves small settings on your device, such as your language, theme, reasoning effort (Low, High or Max), and which chat you had open. These stay on your device.
- **Network and server data:** like most websites, our hosting and network providers process your IP address, browser type and request times so they can deliver the site and protect it from attacks. Our server may keep short error logs to fix problems.

## 2. How we use your information

We use your information to:

- run Cappuccina: answer your messages, keep your chats, remember things you asked her to remember, and build your webpages;
- keep Cappuccina safe and secure, prevent abuse, and fix bugs;
- contact you about important changes to Cappuccina or these policies;
- follow the law.

We **don't** use your information for ads, and we don't sell it or share it for others' marketing.

## 3. Information from Google

Cappuccina's use and transfer of information received from Google APIs follows the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements. Right now we only receive your Google sign-in details (section 1). For Gmail and Calendar data that Cappuccina read before we turned those connections off, this means:

- We only use it to provide Cappuccina to you, for example to show you your old chats.
- We don't use it for ads, sell it, or use it to train AI models.
- When you keep writing in a chat that includes it, it can be sent again to our AI provider (OpenRouter and the zero-data-retention model providers in section 4) as part of that conversation. These providers don't store this data or use it to train AI models.
- Nobody reads it, unless you give us permission, it's needed for security or to follow the law, or the data has been made anonymous.

## 4. Who we share your information with

We share information only with the service providers below, and only what they need to do their job. They may only use it to provide their service to us.

| Provider | What it does | What it receives |
|---|---|---|
| **OpenRouter** | Sends your chat to an AI model and returns the reply. We've set it to only use providers with [zero data retention](https://openrouter.ai/docs/guides/features/zdr), which means they don't store your data or train on it. | Your chat messages, attached files, memories and webpage files that are part of the conversation, including any email or calendar details Cappuccina read in that chat before Gmail and Calendar were turned off |
| **AI model providers** chosen by OpenRouter | Run the AI models (currently DeepSeek V4.1 Flash 1214 for replies, and Nemotron 3.5 Lightning for chat titles) that power Cappuccina. OpenRouter picks from the [providers for DeepSeek V4.1 Flash 1214](https://openrouter.ai/deepseek/deepseek-v4.1-flash-1214/providers) and [providers for Nemotron 3.5 Lightning](https://openrouter.ai/nvidia/nemotron-3.5-lightning/providers) that offer zero data retention, mostly in the United States. | The same as OpenRouter |
| **OpenAI** | Creates and edits images. OpenAI doesn't train on this data. It [keeps it for up to 30 days](https://developers.openai.com/api/docs/guides/your-data) to check for misuse, unless the law or safety needs require keeping it longer. | Your image request, and any image you ask her to edit |
| **Parallel Web Systems** | Web search and reading webpages | The search words Cappuccina uses for your question, the addresses (URLs) of webpages she reads, and what she is looking for on those pages |
| **Google** | Sign-in | What's needed to sign you in, if you sign in with Google |
| **Cloudflare Turnstile** | Checks that a new email sign-up is not a bot | Your IP address and technical information from your browser, when you create an account with email and password |
| **FMHY guide server** (fmhy-mcp.ken.tools) | Looks up free-media sites | The search words Cappuccina uses |
| **Cloudflare** | Delivers the website and protects it | Your requests to Cappuccina, including your IP address |
| **One.com / Dogado.de** | Hosts our server and stores your data. We send account emails (confirmation and password reset) from our own mail server there. | All the data we store |

When Cappuccina reads a webpage for you, Parallel Web Systems visits that page for us. When a webpage Cappuccina builds for you downloads code or files, our server visits those websites. In both cases, the website can see that a server visited, but not who you are.

We may also share information:

- if the law requires it, such as a valid court order;
- to protect someone's safety, or to stop fraud or abuse (for example, we report child sexual abuse material to the authorities);
- if someone else takes over running Cappuccina. We'll tell you first, and this policy will still protect your information.

## 5. Webpage preview links

Each webpage Cappuccina builds has a preview link. **Anyone who has the link can open the preview, without signing in.** The link is long and hard to guess, but please don't put private information in a webpage.

## 6. How long we keep information

- **Chats, files, images and webpages:** until you delete them. Deleting a chat also deletes its messages, attached files, images and webpage.
- **Memories:** until you delete them. Memories are not deleted when you delete a chat. You can delete them one by one or all at once in **Settings → Memory**.
- **Gmail and Calendar tokens:** we deleted these when we turned the connections off, and asked Google to remove Cappuccina's access. You can check this at any time in your [Google Account permissions](https://myaccount.google.com/permissions).
- **Email sign-ups that are not confirmed:** 24 hours. If you don't open the confirmation link, we delete your sign-up details.
- **Password reset links:** 1 hour, or until used.
- **Sign-in sessions:** until 30 days pass without use, 90 days pass since you signed in, or you sign out, whichever comes first.
- **Your account:** until you delete it in **Settings → Account → Danger Zone**. When you do, we delete your account and everything linked to it right away. Copies in our backups are deleted within 30 days. Information we already sent to the providers in section 4 is kept for as long as their own policies say, such as up to 30 days at OpenAI.

We may keep some information longer if the law requires it, or to deal with a safety or abuse issue.

## 7. Your choices and rights

You can always:

- **see and change** your chats, memories and settings in the app;
- **delete** chats, files, memories and your whole account;
- **turn memory off** so Cappuccina doesn't save or use memories;
- **download** the webpages Cappuccina builds for you;
- **remove Cappuccina's access to your Google account** at any time in your [Google Account permissions](https://myaccount.google.com/permissions).

Depending on where you live, you may also have the right to:

- get a copy of your information;
- correct information that is wrong;
- have your information deleted;
- object to or limit how we use it;
- withdraw your consent at any time (this doesn't affect what we did before);
- complain to your local data protection authority.

To use any of these rights, email us at mahaer.mahmud@gmail.com. We may need to check that the request comes from you. We'll answer within 30 days. We don't treat you differently for using your rights.

**For people in the European Economic Area, the UK and Switzerland:** we use your information because we need it to provide the Service you asked for (our contract with you); because you agreed (for example, turning on Adult mode, or connecting Gmail or Calendar before we turned them off); for our legitimate interest in keeping the Service secure and fixing problems; and to follow the law.

## 8. Where your information is stored

Our server is located in Germany. Our service providers may process your information in the United States and other countries. Privacy laws there may be different from where you live. When the law requires it, we use appropriate protections for these transfers, such as the providers' standard contract terms.

## 9. How we protect your information

We use security measures to protect your information. For example, we store passwords only as Argon2id hashes, encrypt Google tokens, keep each webpage in its own isolated container, and limit who can access our server. No system is perfectly secure, so we can't promise that your information will never be accessed without permission. If a security problem affects your information, we'll tell you when the law requires it.

## 10. Young users

Cappuccina is for people **13 and older**. We don't knowingly collect information from children under 13. If we learn that a child under 13 has an account, we'll delete it and its information. If you think a child under 13 is using Cappuccina, please tell us at mahaer.mahmud@gmail.com.

If you are under 18, a parent or legal guardian can also email us at mahaer.mahmud@gmail.com to use your privacy rights for you, or to ask us to delete your account.

While Adult mode is off, Cappuccina tries not to save private details such as phone numbers, home addresses or passwords as memories.

## 11. Changes to this policy

We may update this policy when Cappuccina changes. If a change is important, we'll tell you in the app or by email before it takes effect. The "Last updated" date at the top shows when we last changed it.

## 12. Contact us

Questions about your privacy, or want to use your rights? Email us at mahaer.mahmud@gmail.com.
