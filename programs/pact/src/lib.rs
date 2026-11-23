//! Pact: bilateral, milestone-based SPL-token escrow.
//!
//! A client creates an agreement with 1–8 milestone amounts and funds the
//! total into a program-owned vault. The freelancer submits each milestone
//! (recording a hash commitment of the deliverable); the client releases each
//! submitted milestone to the freelancer. Remaining funds can be refunded to
//! the client only with both parties' consent. Settled or never-funded
//! agreements can be closed by the client to reclaim rent.
//!
//! ## Program-derived addresses
//!
//! | Account   | Seeds                                         | Authority / owner            |
//! |-----------|-----------------------------------------------|------------------------------|
//! | Agreement | `["agreement", client_pubkey, id: [u8; 32]]`  | this program                 |
//! | Vault     | `["vault", agreement_pubkey]`                 | SPL token account, authority = Agreement PDA |
//!
//! `id` is 32 random bytes chosen by the client, so one client can hold any
//! number of agreements. Both bumps are stored on the agreement and reused
//! (canonical bump) so later instructions never re-derive them.
//!
//! Only classic SPL Token mints without a freeze authority are supported.

use anchor_lang::prelude::*;
use anchor_spl::token::{self, CloseAccount, Mint, Token, TokenAccount, TransferChecked};

declare_id!("Bt6vjX3KNPqeAdraBtPvwKUuSRNvTUYD1PUMHBGiTzrF");

/// Seed prefix for agreement PDAs: `["agreement", client, id]`.
pub const AGREEMENT_SEED: &[u8] = b"agreement";
/// Seed prefix for vault PDAs: `["vault", agreement]`.
pub const VAULT_SEED: &[u8] = b"vault";
/// Upper bound on milestones. Space is allocated once at init (no realloc).
pub const MAX_MILESTONES: usize = 8;

#[program]
pub mod pact {
    use super::*;

    /// Create an agreement and its empty vault. The client pays rent.
    pub fn initialize(
        ctx: Context<Initialize>,
        id: [u8; 32],
        commitment: [u8; 32],
        amounts: Vec<u64>,
    ) -> Result<()> {
        let client = ctx.accounts.client.key();
        let freelancer = ctx.accounts.freelancer.key();
        let agreement_key = ctx.accounts.agreement.key();
        require_keys_neq!(client, freelancer, PactError::SameParty);
        require!(
            freelancer != Pubkey::default() && freelancer != agreement_key,
            PactError::InvalidFreelancer
        );
        require!(commitment != [0u8; 32], PactError::InvalidCommitment);
        let total = checked_total(&amounts)?;

        let a = &mut ctx.accounts.agreement;
        a.client = client;
        a.freelancer = freelancer;
        a.mint = ctx.accounts.mint.key();
        a.id = id;
        a.commitment = commitment;
        a.total_amount = total;
        a.released_amount = 0;
        a.status = AgreementStatus::Initialized;
        a.bump = ctx.bumps.agreement;
        a.vault_bump = ctx.bumps.vault;
        a.refund_requester = None;
        a.milestones = amounts
            .iter()
            .map(|&amount| Milestone {
                amount,
                submitted: false,
                released: false,
                submission_hash: [0u8; 32],
            })
            .collect();

        emit!(AgreementCreated {
            agreement: agreement_key,
            client,
            freelancer,
            mint: a.mint,
            total_amount: total,
            milestone_count: amounts.len() as u8,
        });
        Ok(())
    }

    /// Deposit the full agreement total from the client into the vault.
    pub fn fund(ctx: Context<Fund>) -> Result<()> {
        let a = &mut ctx.accounts.agreement;
        require!(
            a.status == AgreementStatus::Initialized,
            PactError::AlreadyFunded
        );
        let amount = a.total_amount;
        a.status = AgreementStatus::Funded;

        token::transfer_checked(
            CpiContext::new(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.source.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.client.to_account_info(),
                },
            ),
            amount,
            ctx.accounts.mint.decimals,
        )?;

        emit!(AgreementFunded {
            agreement: ctx.accounts.agreement.key(),
            amount,
        });
        Ok(())
    }

    /// Freelancer records an immutable deliverable commitment for a milestone.
    pub fn submit(ctx: Context<Submit>, index: u8, submission_hash: [u8; 32]) -> Result<()> {
        require!(submission_hash != [0u8; 32], PactError::InvalidCommitment);
        let a = &mut ctx.accounts.agreement;
        require_active(a)?;
        let m = a
            .milestones
            .get_mut(index as usize)
            .ok_or(PactError::MilestoneOutOfRange)?;
        require!(!m.released, PactError::AlreadyReleased);
        require!(!m.submitted, PactError::AlreadySubmitted);
        m.submitted = true;
        m.submission_hash = submission_hash;

        emit!(MilestoneSubmitted {
            agreement: ctx.accounts.agreement.key(),
            index,
            submission_hash,
        });
        Ok(())
    }

    /// Client approves a submitted milestone; its amount goes to the freelancer.
    pub fn release(ctx: Context<Release>, index: u8) -> Result<()> {
        let agreement_key = ctx.accounts.agreement.key();
        let a = &mut ctx.accounts.agreement;
        let amount = release_amount(a, index)?;
        require!(
            ctx.accounts.vault.amount >= amount,
            PactError::InsufficientEscrow
        );

        // Effects before interaction.
        a.milestones[index as usize].released = true;
        a.released_amount = a
            .released_amount
            .checked_add(amount)
            .ok_or(PactError::Overflow)?;
        if a.released_amount == a.total_amount {
            a.status = AgreementStatus::Completed;
        }
        let released_total = a.released_amount;
        let (client, id, bump) = (a.client, a.id, a.bump);

        transfer_from_vault(
            &ctx.accounts.token_program,
            &ctx.accounts.vault,
            &ctx.accounts.mint,
            &ctx.accounts.destination,
            &ctx.accounts.agreement.to_account_info(),
            &[AGREEMENT_SEED, client.as_ref(), &id, &[bump]],
            amount,
        )?;

        emit!(MilestoneReleased {
            agreement: agreement_key,
            index,
            amount,
            released_total,
        });
        Ok(())
    }

    /// Either party proposes refunding the remaining escrow to the client.
    /// Pauses submissions and releases until approved or withdrawn.
    pub fn request_refund(ctx: Context<PartyAction>) -> Result<()> {
        let party = ctx.accounts.party.key();
        let a = &mut ctx.accounts.agreement;
        require_active(a)?;
        a.refund_requester = Some(party);
        emit!(RefundRequested {
            agreement: ctx.accounts.agreement.key(),
            requester: party,
        });
        Ok(())
    }

    /// The requester cancels their own pending refund request.
    pub fn withdraw_refund_request(ctx: Context<PartyAction>) -> Result<()> {
        let party = ctx.accounts.party.key();
        let a = &mut ctx.accounts.agreement;
        require!(a.status == AgreementStatus::Funded, PactError::NotFunded);
        match a.refund_requester {
            None => return err!(PactError::NoRefundRequest),
            Some(r) if r != party => return err!(PactError::NotRefundRequester),
            Some(_) => {}
        }
        a.refund_requester = None;
        emit!(RefundRequestWithdrawn {
            agreement: ctx.accounts.agreement.key(),
            requester: party,
        });
        Ok(())
    }

    /// The other party consents; unreleased funds return to the client.
    pub fn approve_refund(ctx: Context<ApproveRefund>) -> Result<()> {
        let agreement_key = ctx.accounts.agreement.key();
        let approver = ctx.accounts.party.key();
        let a = &mut ctx.accounts.agreement;
        validate_refund(a, approver)?;
        let amount = a
            .total_amount
            .checked_sub(a.released_amount)
            .ok_or(PactError::Overflow)?;
        require!(amount > 0, PactError::NothingToRefund);
        require!(
            ctx.accounts.vault.amount >= amount,
            PactError::InsufficientEscrow
        );

        a.status = AgreementStatus::Refunded;
        a.refund_requester = None;
        let (client, id, bump) = (a.client, a.id, a.bump);

        transfer_from_vault(
            &ctx.accounts.token_program,
            &ctx.accounts.vault,
            &ctx.accounts.mint,
            &ctx.accounts.destination,
            &ctx.accounts.agreement.to_account_info(),
            &[AGREEMENT_SEED, client.as_ref(), &id, &[bump]],
            amount,
        )?;

        emit!(RefundApproved {
            agreement: agreement_key,
            approver,
            amount,
        });
        Ok(())
    }

    /// Client closes a settled (Completed/Refunded) or never-funded agreement.
    /// Any tokens left in the vault (e.g. unsolicited deposits) are swept to
    /// the client, the vault is closed, and both accounts' rent returns to the
    /// client.
    pub fn close(ctx: Context<Close>) -> Result<()> {
        let a = &ctx.accounts.agreement;
        require!(a.status != AgreementStatus::Funded, PactError::NotClosable);
        let (client, id, bump, status) = (a.client, a.id, a.bump, a.status);
        let seeds: &[&[u8]] = &[AGREEMENT_SEED, client.as_ref(), &id, &[bump]];
        let swept = ctx.accounts.vault.amount;

        if swept > 0 {
            transfer_from_vault(
                &ctx.accounts.token_program,
                &ctx.accounts.vault,
                &ctx.accounts.mint,
                &ctx.accounts.client_token,
                &ctx.accounts.agreement.to_account_info(),
                seeds,
                swept,
            )?;
        }
        token::close_account(CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            CloseAccount {
                account: ctx.accounts.vault.to_account_info(),
                destination: ctx.accounts.client.to_account_info(),
                authority: ctx.accounts.agreement.to_account_info(),
            },
            &[seeds],
        ))?;

        emit!(AgreementClosed {
            agreement: ctx.accounts.agreement.key(),
            client,
            status,
            swept_amount: swept,
        });
        // The agreement account itself is closed by the `close = client`
        // constraint after this handler returns.
        Ok(())
    }
}

// ── Helpers ─────────────────────────────────────────────────────────────

fn transfer_from_vault<'info>(
    token_program: &Program<'info, Token>,
    vault: &Account<'info, TokenAccount>,
    mint: &Account<'info, Mint>,
    destination: &Account<'info, TokenAccount>,
    authority: &AccountInfo<'info>,
    seeds: &[&[u8]],
    amount: u64,
) -> Result<()> {
    token::transfer_checked(
        CpiContext::new_with_signer(
            token_program.key(),
            TransferChecked {
                from: vault.to_account_info(),
                mint: mint.to_account_info(),
                to: destination.to_account_info(),
                authority: authority.clone(),
            },
            &[seeds],
        ),
        amount,
        mint.decimals,
    )
}

/// Sum milestone amounts with overflow checks; 1..=MAX_MILESTONES, each > 0.
pub fn checked_total(amounts: &[u64]) -> Result<u64> {
    require!(
        !amounts.is_empty() && amounts.len() <= MAX_MILESTONES,
        PactError::InvalidMilestoneCount
    );
    amounts.iter().try_fold(0u64, |sum, &amount| {
        require!(amount > 0, PactError::ZeroAmount);
        sum.checked_add(amount).ok_or_else(|| error!(PactError::Overflow))
    })
}

/// Funded and not paused by a refund request.
fn require_active(a: &Agreement) -> Result<()> {
    require!(a.status == AgreementStatus::Funded, PactError::NotFunded);
    require!(a.refund_requester.is_none(), PactError::RefundPending);
    Ok(())
}

pub fn release_amount(a: &Agreement, index: u8) -> Result<u64> {
    require_active(a)?;
    let m = a
        .milestones
        .get(index as usize)
        .ok_or(PactError::MilestoneOutOfRange)?;
    require!(!m.released, PactError::AlreadyReleased);
    require!(m.submitted, PactError::NotSubmitted);
    let after = a
        .released_amount
        .checked_add(m.amount)
        .ok_or(PactError::Overflow)?;
    require!(after <= a.total_amount, PactError::Overflow);
    Ok(m.amount)
}

pub fn validate_refund(a: &Agreement, approver: Pubkey) -> Result<()> {
    require!(a.status == AgreementStatus::Funded, PactError::NotFunded);
    require!(
        approver == a.client || approver == a.freelancer,
        PactError::NotParty
    );
    match a.refund_requester {
        None => err!(PactError::NoRefundRequest),
        Some(r) if r == approver => err!(PactError::CannotApproveOwnRequest),
        Some(_) => Ok(()),
    }
}

// ── Accounts ────────────────────────────────────────────────────────────

#[derive(Accounts)]
#[instruction(id: [u8; 32])]
pub struct Initialize<'info> {
    #[account(mut)]
    pub client: Signer<'info>,
    /// CHECK: Only the public key is stored as the payee. It is never read,
    /// written, or used as a signer; payouts are constrained to token
    /// accounts whose `owner` equals this key.
    pub freelancer: UncheckedAccount<'info>,
    #[account(constraint = mint.freeze_authority.is_none() @ PactError::FreezeAuthority)]
    pub mint: Account<'info, Mint>,
    #[account(
        init,
        payer = client,
        space = 8 + Agreement::INIT_SPACE,
        seeds = [AGREEMENT_SEED, client.key().as_ref(), &id],
        bump,
    )]
    pub agreement: Account<'info, Agreement>,
    #[account(
        init,
        payer = client,
        seeds = [VAULT_SEED, agreement.key().as_ref()],
        bump,
        token::mint = mint,
        token::authority = agreement,
    )]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Fund<'info> {
    pub client: Signer<'info>,
    #[account(
        mut,
        has_one = client @ PactError::NotClient,
        has_one = mint,
        seeds = [AGREEMENT_SEED, agreement.client.as_ref(), &agreement.id],
        bump = agreement.bump,
    )]
    pub agreement: Account<'info, Agreement>,
    pub mint: Account<'info, Mint>,
    #[account(mut, token::mint = mint, token::authority = client)]
    pub source: Account<'info, TokenAccount>,
    #[account(
        mut,
        seeds = [VAULT_SEED, agreement.key().as_ref()],
        bump = agreement.vault_bump,
        token::mint = mint,
        token::authority = agreement,
    )]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct Submit<'info> {
    pub freelancer: Signer<'info>,
    #[account(
        mut,
        has_one = freelancer @ PactError::NotFreelancer,
        seeds = [AGREEMENT_SEED, agreement.client.as_ref(), &agreement.id],
        bump = agreement.bump,
    )]
    pub agreement: Account<'info, Agreement>,
}

#[derive(Accounts)]
pub struct Release<'info> {
    pub client: Signer<'info>,
    #[account(
        mut,
        has_one = client @ PactError::NotClient,
        has_one = mint,
        seeds = [AGREEMENT_SEED, agreement.client.as_ref(), &agreement.id],
        bump = agreement.bump,
    )]
    pub agreement: Account<'info, Agreement>,
    pub mint: Account<'info, Mint>,
    #[account(
        mut,
        seeds = [VAULT_SEED, agreement.key().as_ref()],
        bump = agreement.vault_bump,
        token::mint = mint,
        token::authority = agreement,
    )]
    pub vault: Account<'info, TokenAccount>,
    #[account(
        mut,
        token::mint = mint,
        constraint = destination.owner == agreement.freelancer @ PactError::WrongDestination,
    )]
    pub destination: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct PartyAction<'info> {
    pub party: Signer<'info>,
    #[account(
        mut,
        seeds = [AGREEMENT_SEED, agreement.client.as_ref(), &agreement.id],
        bump = agreement.bump,
        constraint = party.key() == agreement.client
            || party.key() == agreement.freelancer @ PactError::NotParty,
    )]
    pub agreement: Account<'info, Agreement>,
}

#[derive(Accounts)]
pub struct ApproveRefund<'info> {
    pub party: Signer<'info>,
    #[account(
        mut,
        has_one = mint,
        seeds = [AGREEMENT_SEED, agreement.client.as_ref(), &agreement.id],
        bump = agreement.bump,
        constraint = party.key() == agreement.client
            || party.key() == agreement.freelancer @ PactError::NotParty,
    )]
    pub agreement: Account<'info, Agreement>,
    pub mint: Account<'info, Mint>,
    #[account(
        mut,
        seeds = [VAULT_SEED, agreement.key().as_ref()],
        bump = agreement.vault_bump,
        token::mint = mint,
        token::authority = agreement,
    )]
    pub vault: Account<'info, TokenAccount>,
    #[account(
        mut,
        token::mint = mint,
        constraint = destination.owner == agreement.client @ PactError::WrongDestination,
    )]
    pub destination: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct Close<'info> {
    #[account(mut)]
    pub client: Signer<'info>,
    #[account(
        mut,
        close = client,
        has_one = client @ PactError::NotClient,
        has_one = mint,
        seeds = [AGREEMENT_SEED, agreement.client.as_ref(), &agreement.id],
        bump = agreement.bump,
    )]
    pub agreement: Account<'info, Agreement>,
    pub mint: Account<'info, Mint>,
    #[account(
        mut,
        seeds = [VAULT_SEED, agreement.key().as_ref()],
        bump = agreement.vault_bump,
        token::mint = mint,
        token::authority = agreement,
    )]
    pub vault: Account<'info, TokenAccount>,
    /// Receives any tokens left in the vault.
    #[account(mut, token::mint = mint, token::authority = client)]
    pub client_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

// ── State ───────────────────────────────────────────────────────────────

#[account]
#[derive(InitSpace)]
pub struct Agreement {
    pub client: Pubkey,
    pub freelancer: Pubkey,
    pub mint: Pubkey,
    /// Random 32-byte id; part of the PDA seeds.
    pub id: [u8; 32],
    /// SHA-256 of the canonical off-chain agreement metadata.
    pub commitment: [u8; 32],
    pub total_amount: u64,
    pub released_amount: u64,
    pub status: AgreementStatus,
    pub bump: u8,
    pub vault_bump: u8,
    pub refund_requester: Option<Pubkey>,
    #[max_len(MAX_MILESTONES)]
    pub milestones: Vec<Milestone>,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, InitSpace)]
pub struct Milestone {
    pub amount: u64,
    pub submitted: bool,
    pub released: bool,
    /// SHA-256 of the canonical deliverable (url + note); zero until submitted.
    pub submission_hash: [u8; 32],
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum AgreementStatus {
    Initialized,
    Funded,
    Completed,
    Refunded,
}

// ── Events ──────────────────────────────────────────────────────────────

#[event]
pub struct AgreementCreated {
    pub agreement: Pubkey,
    pub client: Pubkey,
    pub freelancer: Pubkey,
    pub mint: Pubkey,
    pub total_amount: u64,
    pub milestone_count: u8,
}
#[event]
pub struct AgreementFunded {
    pub agreement: Pubkey,
    pub amount: u64,
}
#[event]
pub struct MilestoneSubmitted {
    pub agreement: Pubkey,
    pub index: u8,
    pub submission_hash: [u8; 32],
}
#[event]
pub struct MilestoneReleased {
    pub agreement: Pubkey,
    pub index: u8,
    pub amount: u64,
    pub released_total: u64,
}
#[event]
pub struct RefundRequested {
    pub agreement: Pubkey,
    pub requester: Pubkey,
}
#[event]
pub struct RefundRequestWithdrawn {
    pub agreement: Pubkey,
    pub requester: Pubkey,
}
#[event]
pub struct RefundApproved {
    pub agreement: Pubkey,
    pub approver: Pubkey,
    pub amount: u64,
}
#[event]
pub struct AgreementClosed {
    pub agreement: Pubkey,
    pub client: Pubkey,
    pub status: AgreementStatus,
    pub swept_amount: u64,
}

// ── Errors ──────────────────────────────────────────────────────────────

#[error_code]
pub enum PactError {
    #[msg("Client and freelancer must be different wallets")]
    SameParty,
    #[msg("Freelancer must be a real wallet address")]
    InvalidFreelancer,
    #[msg("An agreement needs between 1 and 8 milestones")]
    InvalidMilestoneCount,
    #[msg("Every milestone amount must be greater than zero")]
    ZeroAmount,
    #[msg("Commitment hash cannot be all zeros")]
    InvalidCommitment,
    #[msg("The token mint must not have a freeze authority")]
    FreezeAuthority,
    #[msg("Arithmetic overflow")]
    Overflow,
    #[msg("This agreement has already been funded")]
    AlreadyFunded,
    #[msg("This action needs a funded, unsettled agreement")]
    NotFunded,
    #[msg("Only the client can do this")]
    NotClient,
    #[msg("Only the freelancer can do this")]
    NotFreelancer,
    #[msg("Only the client or the freelancer can do this")]
    NotParty,
    #[msg("Milestone index is out of range")]
    MilestoneOutOfRange,
    #[msg("This milestone has already been paid")]
    AlreadyReleased,
    #[msg("The freelancer hasn't submitted this milestone yet")]
    NotSubmitted,
    #[msg("This milestone has already been submitted")]
    AlreadySubmitted,
    #[msg("The destination token account belongs to the wrong wallet")]
    WrongDestination,
    #[msg("The vault holds less than the amount due")]
    InsufficientEscrow,
    #[msg("A refund request is pending; approve or withdraw it first")]
    RefundPending,
    #[msg("There is no pending refund request")]
    NoRefundRequest,
    #[msg("Only the party who requested the refund can withdraw it")]
    NotRefundRequester,
    #[msg("The other party must approve your refund request")]
    CannotApproveOwnRequest,
    #[msg("Nothing is left in escrow to refund")]
    NothingToRefund,
    #[msg("Only settled or never-funded agreements can be closed")]
    NotClosable,
}

// ── Unit tests for pure validation logic ────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn agreement() -> Agreement {
        Agreement {
            client: Pubkey::new_unique(),
            freelancer: Pubkey::new_unique(),
            mint: Pubkey::new_unique(),
            id: [1; 32],
            commitment: [2; 32],
            total_amount: 100,
            released_amount: 0,
            status: AgreementStatus::Funded,
            bump: 255,
            vault_bump: 254,
            refund_requester: None,
            milestones: vec![Milestone {
                amount: 100,
                submitted: true,
                released: false,
                submission_hash: [3; 32],
            }],
        }
    }

    #[test]
    fn totals_reject_zero_overflow_and_bad_counts() {
        assert!(checked_total(&[0]).is_err());
        assert!(checked_total(&[u64::MAX, 1]).is_err());
        assert!(checked_total(&[]).is_err());
        assert!(checked_total(&[1; MAX_MILESTONES + 1]).is_err());
        assert_eq!(checked_total(&[1, 2, 3]).unwrap(), 6);
    }
    #[test]
    fn release_requires_submission_and_blocks_double_pay() {
        let mut a = agreement();
        assert_eq!(release_amount(&a, 0).unwrap(), 100);
        a.milestones[0].released = true;
        assert!(release_amount(&a, 0).is_err());
        let mut b = agreement();
        b.milestones[0].submitted = false;
        assert!(release_amount(&b, 0).is_err());
        assert!(release_amount(&agreement(), 1).is_err());
    }
    #[test]
    fn release_blocked_when_paused_or_settled() {
        let mut a = agreement();
        a.refund_requester = Some(a.client);
        assert!(release_amount(&a, 0).is_err());
        for status in [
            AgreementStatus::Initialized,
            AgreementStatus::Completed,
            AgreementStatus::Refunded,
        ] {
            let mut b = agreement();
            b.status = status;
            assert!(release_amount(&b, 0).is_err());
        }
    }
    #[test]
    fn refund_needs_the_other_party() {
        let mut a = agreement();
        assert!(validate_refund(&a, a.freelancer).is_err()); // nothing requested
        a.refund_requester = Some(a.client);
        assert!(validate_refund(&a, a.client).is_err()); // self-approval
        assert!(validate_refund(&a, Pubkey::new_unique()).is_err()); // outsider
        assert!(validate_refund(&a, a.freelancer).is_ok());
    }
    #[test]
    fn space_fits_max_milestones() {
        // 8 discriminator + fixed fields + Option<Pubkey> + Vec prefix + 8 milestones
        assert_eq!(
            Agreement::INIT_SPACE,
            32 * 5 + 8 * 2 + 1 + 1 + 1 + (1 + 32) + 4 + MAX_MILESTONES * (8 + 1 + 1 + 32)
        );
    }
}
