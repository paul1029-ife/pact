# Pact Payout Risk: demo video script

Narration for the 3-minute hackathon demo. About 296 words, roughly 2:38 at a
normal pace. The video in `demo-output/` is timed to these scenes.

## Using it in ElevenLabs

1. Open **Text to Speech** and choose a calm, clear voice. Narration voices
   such as "Brian", "Adam" or "Charlotte" suit product demos.
2. Model: **Eleven Multilingual v2** (or v3). Settings: Stability about 50%,
   Similarity about 75%, Style 0–15%, Speed 1.0.
3. **Studio (projects):** paste `elevenlabs-studio.txt`. Each paragraph becomes
   one clip, and Studio adds the pauses. **Text to Speech box:** paste
   `elevenlabs-script.txt` instead; its `<break time="0.8s" />` tags add the
   pauses there. Never paste the break tags into Studio: each becomes an
   empty clip that fails.
4. Download as MP3 and send it back. I'll re-time the video to the real audio
   and combine the two into one file.

Numbers are written out in words, and SOL, USDC and USDG are spelled the way
they should be said. If a voice reads "USDG" oddly, change it to "U S D G".

## Scenes

| # | Scene | On screen | Est. length |
| --- | --- | --- | --- |
| 1 | 1-hook | Home page with the live Payout Risk snapshot | 20s |
| 2 | 2-headline | Payout Risk page, headline card | 33s |
| 3 | 3-controls | Switch project length, type an amount | 13s |
| 4 | 4-table | Range-of-outcomes table | 22s |
| 5 | 5-peg-liquidity | Peg and Solana liquidity panels | 17s |
| 6 | 6-wallet | Wallet exposure check | 13s |
| 7 | 7-share | Share card, embed code and the embedded chart | 15s |
| 8 | 8-escrow | Escrow section, then the agreement form | 16s |
| 9 | 9-close | Closing card | 9s |

## Narration by scene

**1. Home page with the live Payout Risk snapshot**

Freelancers on Solana get paid in tokens. But a token is not a dollar. Agree to three thousand dollars of SOL for a month-long project, and what actually arrives on payday? Pact Payout Risk answers that with data.

**2. Payout Risk page, headline card**

It takes a year of daily prices from the CoinGecko API, for eight tokens people get paid in on Solana. Every day becomes a project, funded that day and released thirty days later. The headline is written from the numbers. Paid in SOL, forty-three percent of thirty-day projects lost more than five percent. The worst lost forty-six percent. In USDC, the same project barely moved.

**3. Switch project length, type an amount**

Change the project length, from a one-week sprint to a three-month build. Type in your agreement value, and the results turn into dollars.

**4. Range-of-outcomes table**

Each bar is the range of outcomes, safest first. The stablecoins sit on the zero line. Jupiter, Jito staked SOL, SOL and Bonk spread across tens of percent. And the worst-window column shows USDG once slipped three and a half percent.

**5. Peg and Solana liquidity panels**

Did the dollar stay a dollar? And can you cash out on Solana? Peg history comes from CoinGecko prices, and liquidity for each Solana mint comes from CoinGecko's on-chain DEX data.

**6. Wallet exposure check**

Paste any Solana wallet. Payout Risk reads its balances from Solana mainnet, prices them with CoinGecko, and shows what a bad month could cost.

**7. Share card, embed code and the embedded chart**

Every insight is built to travel. Shared links unfold on X as a live card, and writers can embed the chart in a newsletter, where it keeps updating.

**8. Escrow section, then the agreement form**

Once you've chosen how to get paid, Pact locks it in. A client funds every milestone into a Solana escrow program, and releases each payment as the work is approved.

**9. Closing card**

Pact Payout Risk. Know what you'll really be paid, before you sign. Data provided by CoinGecko.
