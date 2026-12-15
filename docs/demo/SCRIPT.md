# Pact Payout Risk: demo video script

Narration for the 3-minute hackathon demo. About 391 words, roughly 2:44 at a
normal pace. The video in `demo-output/` is timed to these scenes.

## Using it in ElevenLabs

1. Open **Text to Speech** and choose a calm, clear voice. Narration voices
   such as "Brian", "Adam" or "Charlotte" suit product demos.
2. Model: **Eleven Multilingual v2** (or v3). Settings: Stability about 50%,
   Similarity about 75%, Style 0–15%, Speed 1.0.
3. Paste the whole of `elevenlabs-script.txt`. The `<break time="0.8s" />`
   tags add short pauses between scenes.
4. Download as MP3 and send it back. I'll re-time the video to the real audio
   and combine the two into one file.

Numbers are written out in words, and SOL, USDC and USDG are spelled the way
they should be said. If a voice reads "USDG" oddly, change it to "U S D G".

## Scenes

| # | Scene | On screen | Est. length |
| --- | --- | --- | --- |
| 1 | 1-hook | Home page with the live Payout Risk snapshot | 16s |
| 2 | 2-headline | Payout Risk page, headline card | 33s |
| 3 | 3-controls | Switch project length, type an amount | 15s |
| 4 | 4-table | Range-of-outcomes table | 21s |
| 5 | 5-peg-liquidity | Peg and Solana liquidity panels | 18s |
| 6 | 6-wallet | Wallet exposure check | 16s |
| 7 | 7-share | Share card, embed code and the embedded chart | 16s |
| 8 | 8-escrow | Escrow section, then the agreement form | 18s |
| 9 | 9-close | Closing card | 10s |

## Narration by scene

**1. Home page with the live Payout Risk snapshot**

Freelancers on Solana get paid in tokens. But a token is not a dollar. Agree to three thousand dollars of SOL for a month-long project, and what actually arrives on payday? Pact Payout Risk answers that with data.

**2. Payout Risk page, headline card**

It takes a year of daily prices from the CoinGecko API, for eight tokens people actually get paid in on Solana. Every day of the past year becomes a project: funded that day, and released thirty days later. The headline is written from the numbers. Paid in SOL, forty-three percent of thirty-day projects lost more than five percent before release. The worst one lost forty-six percent. The same project paid in USDC never moved more than a third of a percent.

**3. Switch project length, type an amount**

Change the project length, from a one-week sprint to a three-month build, and every number updates. Type in your agreement value, and the results turn into dollars: the worst one-in-twenty outcome, and the typical one.

**4. Range-of-outcomes table**

Each bar is the range of outcomes, sorted safest first. The four stablecoins sit right on the zero line. Jupiter, Jito staked SOL, SOL and Bonk spread across tens of percent. And the worst-window column catches what averages hide: USDG once slipped three and a half percent below a dollar.

**5. Peg and Solana liquidity panels**

Two more questions matter before you choose a payout token. Did the dollar stay a dollar? And can you cash out on Solana? Peg history comes from CoinGecko prices, and liquidity and volume for each Solana mint come from CoinGecko's on-chain DEX data.

**6. Wallet exposure check**

Paste any Solana wallet, or use the one you've connected. Payout Risk reads its balances straight from Solana mainnet, prices them with CoinGecko, and shows how much sits in volatile tokens, and what a bad month could cost.

**7. Share card, embed code and the embedded chart**

Every insight is built to travel. A shared link unfolds on X as a live card with the headline and chart. And writers can embed the chart in a newsletter or blog, where it keeps updating after they publish.

**8. Escrow section, then the agreement form**

Once you've chosen how to get paid, Pact locks it in. A client funds every milestone once, into a Solana escrow program, and releases each payment as the work is approved. And the agreement form links back to Payout Risk, right at that decision.

**9. Closing card**

Pact Payout Risk. Know what you'll really be paid, before you sign. Data provided by CoinGecko, and the code is open on GitHub.
