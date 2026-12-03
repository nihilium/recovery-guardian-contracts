//! Who may lift a pause: the resume-quorum check, apart from the signatures themselves.
//!
//! [`crate::verify`] proves the named keys signed. This proves the named keys are enough, distinct
//! members. Separate, because one knows about signatures and the other about quorums.

use anchor_lang::prelude::*;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum QuorumError {
    /// Fewer names than the threshold.
    BelowThreshold,
    /// A named signer is not in the quorum.
    NotMember,
    /// A member named twice. Plurality is counted over distinct members.
    Duplicate,
}

/// `signers` are a threshold of distinct quorum members. The caller then verifies each one signed,
/// in this same order.
pub fn check_resume_signers(
    members: &[Pubkey],
    threshold: u8,
    signers: &[Pubkey],
) -> core::result::Result<(), QuorumError> {
    if signers.len() < usize::from(threshold) {
        return Err(QuorumError::BelowThreshold);
    }
    for (i, signer) in signers.iter().enumerate() {
        if !members.contains(signer) {
            return Err(QuorumError::NotMember);
        }
        if signers[..i].contains(signer) {
            return Err(QuorumError::Duplicate);
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn key(b: u8) -> Pubkey {
        Pubkey::new_from_array([b; 32])
    }

    #[test]
    fn a_threshold_of_distinct_members_passes() {
        let members = [key(1), key(2), key(3)];
        assert_eq!(check_resume_signers(&members, 2, &[key(3), key(1)]), Ok(()));
        assert_eq!(check_resume_signers(&members, 2, &[key(1), key(2), key(3)]), Ok(()));
    }

    #[test]
    fn too_few_a_stranger_or_a_repeat_fails() {
        let members = [key(1), key(2), key(3)];
        assert_eq!(check_resume_signers(&members, 2, &[key(1)]), Err(QuorumError::BelowThreshold));
        assert_eq!(check_resume_signers(&members, 2, &[key(1), key(9)]), Err(QuorumError::NotMember));
        assert_eq!(check_resume_signers(&members, 2, &[key(1), key(1)]), Err(QuorumError::Duplicate));
    }
}
