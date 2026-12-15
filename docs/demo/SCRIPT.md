# Pact Payout Risk: demo video script

Narration for the 3-minute hackathon demo. About 395 words, roughly 2:45 at a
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
| 1 | 1-hook | Title banner | 14s |
| 2 | 2-pact | Pact landing page, escrow card | 20s |
| 3 | 3-headline | Payout Risk page, headline card | 34s |
| 4 | 4-controls | Switch project length, type an amount | 15s |
| 5 | 5-table | Range-of-outcomes table | 21s |
| 6 | 6-peg-liquidity | Peg and Solana liquidity panels | 18s |
| 7 | 7-wallet | Wallet exposure check | 18s |
| 8 | 8-pact-link | Agreement form linking to Payout Risk, then sharing | 15s |
| 9 | 9-close | Closing banner | 10s |

## Narration by scene

**1. Title banner**

Freelancers on Solana get paid in tokens. But a token is not a dollar. If you agree to three thousand dollars of SOL, and the work takes a month, what actually arrives on payday?

**2. Pact landing page, escrow card**

This is Pact, a milestone escrow on Solana. A client funds the whole project once, into a program-owned vault, and releases each milestone as the work is approved. But escrow locks a token amount, not a dollar amount. So for the CoinGecko Long Tail hackathon, I built Payout Risk.

**3. Payout Risk page, headline card**

Payout Risk takes a year of daily prices from the CoinGecko API, for eight tokens people actually get paid in on Solana. Every day of the past year becomes a project: funded that day, and released thirty days later. The page writes its headline from the numbers. Paid in SOL, forty-three percent of thirty-day projects lost more than five percent before release. The worst one lost forty-six percent. The same project paid in USDC never moved more than a third of a percent.

**4. Switch project length, type an amount**

Change the project length, from a one-week sprint to a three-month build, and every number updates. Type in your agreement value, and the results turn into dollars: the worst one-in-twenty outcome, and the typical one.

**5. Range-of-outcomes table**

Each bar is the range of outcomes, sorted safest first. The four stablecoins sit right on the zero line. Jupiter, Jito staked SOL, SOL and Bonk spread across tens of percent. And the worst-window column catches what averages hide: USDG once slipped three and a half percent below a dollar.

**6. Peg and Solana liquidity panels**

Two more questions matter before you choose a payout token. Did the dollar stay a dollar? And can you cash out on Solana? Peg history comes from CoinGecko prices, and liquidity and volume for each Solana mint come from CoinGecko's on-chain DEX data.

**7. Wallet exposure check**

Paste any Solana wallet, or use the one you've connected. Payout Risk reads its balances straight from Solana mainnet, prices them with CoinGecko, and shows how much sits in volatile tokens, and what a bad month could cost. There's nothing to sign.

**8. Agreement form linking to Payout Risk, then sharing**

Back in Pact, the agreement form links here at the exact moment you choose how to get paid. And every view can be shared on X with a permalink, with the raw data available as JSON.

**9. Closing banner**

Pact Payout Risk. Know what you'll really be paid, before you sign. Data provided by CoinGecko, and the code is open on GitHub.
