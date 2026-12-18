//// Field-level access to a vault datum held as raw `Data`.
////
//// A typed cast (`expect d: VaultDatum = raw`) checks the constructor and all
//// seven fields every time, and that check is both executed and stored in the
//// script, so it costs fee twice: in execution units and in the reference
//// script's size. Spending a vault never needs that check. A vault datum is
//// fully validated once, when Subscribe creates it, and every later state is
//// either the same datum (TopUp) or one this module rebuilds from it
//// (Charge). So a vault input's datum is well-formed by construction, and the
//// spend paths read just the fields their rule needs. Each read still goes
//// through a typed builtin (`un_b_data` / `un_i_data`), which fails on a
//// value of the wrong kind.
////
//// Field order mirrors `VaultDatum` in types.ak:
////   0 provider · 1 subscriber · 2 policy · 3 token_body · 4 member_number
////   5 paid_cycles · 6 next_charge

use aiken/builtin
use aiken/crypto.{VerificationKeyHash}
use cardano/assets.{PolicyId}
use subscription_vault/types.{cycle_interval_ms, max_member_number}

/// The datum's fields, in declaration order.
pub fn fields(raw: Data) -> List<Data> {
  builtin.unconstr_fields(raw)
}

/// Provider pubkey hash (field 0).
pub fn provider(fs: List<Data>) -> VerificationKeyHash {
  builtin.un_b_data(builtin.head_list(fs))
}

/// Subscriber pubkey hash (field 1).
pub fn subscriber(fs: List<Data>) -> VerificationKeyHash {
  builtin.un_b_data(builtin.head_list(builtin.tail_list(fs)))
}

/// Member-NFT policy id (field 2).
pub fn policy(fs: List<Data>) -> PolicyId {
  builtin.un_b_data(builtin.head_list(builtin.tail_list(builtin.tail_list(fs))))
}

/// Shared CIP-68 token body (field 3).
pub fn token_body(fs: List<Data>) -> ByteArray {
  builtin.un_b_data(
    builtin.head_list(
      builtin.tail_list(builtin.tail_list(builtin.tail_list(fs))),
    ),
  )
}

/// The last two fields, `[paid_cycles, next_charge]`.
pub fn counters(fs: List<Data>) -> List<Data> {
  builtin.tail_list(
    builtin.tail_list(
      builtin.tail_list(builtin.tail_list(builtin.tail_list(fs))),
    ),
  )
}

/// Cycles paid so far (field 5), from `counters`.
pub fn paid_cycles(cs: List<Data>) -> Int {
  builtin.un_i_data(builtin.head_list(cs))
}

/// Next allowed charge time, POSIX ms (field 6), from `counters`.
pub fn next_charge(cs: List<Data>) -> Int {
  builtin.un_i_data(builtin.head_list(builtin.tail_list(cs)))
}

/// The datum after one more cycle is charged at `now`: the first five fields
/// are carried over untouched as raw data, the two counters are replaced.
pub fn charged(fs: List<Data>, paid_cycles: Int, now: Int) -> Data {
  let f1 = builtin.tail_list(fs)
  let f2 = builtin.tail_list(f1)
  let f3 = builtin.tail_list(f2)
  let f4 = builtin.tail_list(f3)
  builtin.constr_data(
    0,
    [
      builtin.head_list(fs),
      builtin.head_list(f1),
      builtin.head_list(f2),
      builtin.head_list(f3),
      builtin.head_list(f4),
      builtin.i_data(paid_cycles + 1),
      builtin.i_data(now + cycle_interval_ms),
    ],
  )
}

/// Full shape check for a datum being CREATED (Subscribe), returning its
/// fields: constructor 0, exactly seven fields, 28-byte key hashes and
/// policy, a byte-string token body and integer counters. This is the one
/// gate every vault datum passes; the readers above rely on it.
pub fn validated(raw: Data) -> List<Data> {
  let pair = builtin.un_constr_data(raw)
  expect builtin.fst_pair(pair) == 0
  let fs = builtin.snd_pair(pair)
  expect [p, s, pol, body, num, paid, next] = fs
  expect and {
      hash28(p),
      hash28(s),
      hash28(pol),
      builtin.length_of_bytearray(builtin.un_b_data(body)) >= 0,
      builtin.un_i_data(num) >= 0,
      builtin.un_i_data(num) < max_member_number,
      builtin.un_i_data(paid) >= 0,
      builtin.un_i_data(next) >= 0,
    }
  fs
}

fn hash28(d: Data) -> Bool {
  builtin.length_of_bytearray(builtin.un_b_data(d)) == 28
}
