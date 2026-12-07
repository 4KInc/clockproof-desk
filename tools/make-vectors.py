#!/usr/bin/env python3
"""Build golden test vectors for the JavaScript verifier.

Chains are built here with PyNaCl (independently of the JavaScript code) and the
expected result of each one comes from Clockproof's own tools/cp-verify.py, so the
JavaScript port is tested against the reference verifier, not against itself.

    python3 tools/make-vectors.py --ref ../clockproof/tools/cp-verify.py --out test/vectors

Needs PyNaCl (pip install pynacl==1.5.0).
"""
import argparse
import hashlib
import importlib.util
import json
import os
import struct

from nacl.signing import SigningKey


def load_cpv(path):
    spec = importlib.util.spec_from_file_location("cpv", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


SK = SigningKey(bytes(range(32)))
OTHER = SigningKey(bytes(32))


def body(cpv, rtype, seq, boot, mono, ta, tb, dist, dist_b, aux=0, aux2=0, flags=0, prev=bytes(32), motion=-1):
    return struct.pack(cpv.BODY_FMT, cpv.REC_MAGIC, 1, rtype, seq, boot, mono, ta, tb,
                       dist, dist_b, motion, flags, aux, aux2, prev, bytes(16))


def build(cpv, specs, sk=SK, embed=None):
    out = bytearray(cpv.EXPORT_MAGIC + (embed or bytes(sk.verify_key)))
    prev = bytes(32)
    for i, s in enumerate(specs):
        b = body(cpv, seq=s.get("seq", i), prev=s.get("prev", prev),
                 **{k: v for k, v in s.items() if k not in ("seq", "prev")})
        out += b + sk.sign(b).signature
        prev = hashlib.blake2b(b, digest_size=32).digest()
    return bytes(out)


def good():
    r = [dict(rtype=1, boot=1, mono=1, ta=0, tb=0, dist=0, dist_b=0, aux2=500000)]
    for k in range(1, 5):
        r.append(dict(rtype=2, boot=1, mono=1 + k, ta=k * 10, tb=k * 10, dist=k * 5000, dist_b=k * 5000))
    return r


def rich():
    """Every record type, two boots ended both ways, a blocker episode and a refused write."""
    um = 500000
    s = [dict(rtype=1, boot=1, mono=10, ta=0, tb=0, dist=0, dist_b=0, aux2=um)]
    t = 0
    def cp(rtype=2, **kw):
        nonlocal t
        t += 1
        last = s[-1]
        base = dict(rtype=rtype, boot=last["boot"], mono=last["mono"] + 1000, ta=last["ta"], tb=last["tb"],
                    dist=last["dist"], dist_b=last["dist_b"])
        base.update(kw)
        s.append(base)
    for _ in range(3):
        last = s[-1]
        cp(ta=last["ta"] + 200, tb=last["tb"] + 200, dist=last["dist"] + 100000, dist_b=last["dist_b"] + 100000)
    cp(rtype=7, aux=4242, aux2=(2 << 32) | 1000)                      # refused write
    cp(rtype=3, aux=1, aux2=120_000_000)                               # gap
    cp(rtype=4, aux=1)                                                 # resume
    last = s[-1]
    cp(rtype=8, aux=1, aux2=2000, tb=last["tb"] + 4, dist_b=last["dist_b"] + 2000, flags=1)  # blocker
    last = s[-1]
    cp(rtype=2, tb=last["tb"] + 400, dist_b=last["dist_b"] + 200000, flags=1)
    last = s[-1]
    cp(rtype=12, aux=1, aux2=202000, ta=last["ta"] + 2, dist=last["dist"] + 1000, flags=0)
    cp(rtype=9, aux=37)                                                # sensor mismatch 3.7 %
    cp(rtype=10, aux2=505000)                                          # calibration change
    cp(rtype=6)                                                        # shutdown
    last = s[-1]
    s.append(dict(rtype=11, boot=2, mono=5, ta=0, tb=0, dist=last["dist"], dist_b=last["dist_b"], aux2=len(s) - 1))
    last = s[-1]
    s.append(dict(rtype=2, boot=2, mono=1000, ta=100, tb=100, dist=last["dist"] + 50500, dist_b=last["dist_b"] + 50500))
    last = s[-1]
    s.append(dict(rtype=5, boot=3, mono=7, ta=0, tb=0, dist=last["dist"], dist_b=last["dist_b"], aux2=len(s) - 1))
    return s


def flip(data, cpv, rec, field_off, bit=1):
    d = bytearray(data)
    d[cpv.HDR + rec * cpv.REC + field_off] ^= bit
    return bytes(d)


def cases(cpv):
    pk = bytes(SK.verify_key)
    g = build(cpv, good())
    out = {
        "good": (g, pk),
        "rich": (build(cpv, rich()), pk),
        "wrong-key": (build(cpv, good(), OTHER), pk),
        "embedded-key-differs": (build(cpv, good(), embed=bytes(OTHER.verify_key)), pk),
        "flip-dist-rec2": (flip(g, cpv, 2, 48), pk),
        "flip-sig-rec3": (flip(g, cpv, 3, 128 + 10), pk),
        "deleted-rec2": (g[:cpv.HDR + 2 * cpv.REC] + g[cpv.HDR + 3 * cpv.REC:], pk),
        "partial": (g[:-5], pk),
        "bad-magic": (b"NOTCLOCK" + g[8:], pk),
        "empty": (g[:cpv.HDR], pk),
    }
    s = good(); s[3]["dist"] = 1000
    out["resigned-rollback"] = (build(cpv, s), pk)
    s = good(); s[2]["prev"] = bytes(32)
    out["prev-hash-broken"] = (build(cpv, s), pk)
    s = good() + [dict(rtype=11, boot=2, mono=1, ta=0, tb=0, dist=20000, dist_b=20000, aux2=4)]
    out["boot-without-shutdown"] = (build(cpv, s), pk)
    s[5]["rtype"] = 5
    out["powerloss-ok"] = (build(cpv, s), pk)
    s[5]["aux2"] = 3
    out["powerloss-wrong-pointer"] = (build(cpv, s), pk)
    s = good() + [dict(rtype=2, boot=3, mono=1, ta=0, tb=0, dist=20000, dist_b=20000)]
    out["boot-id-jump"] = (build(cpv, s), pk)
    s = good() + [dict(rtype=5, boot=1, mono=9, ta=40, tb=40, dist=20000, dist_b=20000, aux2=4)]
    out["powerloss-same-boot"] = (build(cpv, s), pk)
    s = good(); s[3]["ta"] = 5
    out["ticks-backwards"] = (build(cpv, s), pk)
    s = good(); s[0]["rtype"] = 2
    out["first-not-genesis"] = (build(cpv, s), pk)
    s = good(); s[1]["flags"] = 0x80
    out["unknown-flags"] = (build(cpv, s), pk)
    s = good(); s[2]["rtype"] = 99
    out["unknown-type"] = (build(cpv, s), pk)
    s = good(); s[4]["rtype"] = 1
    out["second-genesis"] = (build(cpv, s), pk)
    s = good(); s[3]["dist_b"] = 1
    out["witness-backwards"] = (build(cpv, s), pk)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ref", required=True, help="path to Clockproof's tools/cp-verify.py")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    cpv = load_cpv(a.ref)
    os.makedirs(a.out, exist_ok=True)
    expected = {}
    for name, (data, pk) in cases(cpv).items():
        with open(os.path.join(a.out, name + ".bin"), "wb") as f:
            f.write(data)
        try:
            recs, warnings = cpv.verify(data, pk)
            expected[name] = {"ok": True, "records": len(recs), "warnings": warnings,
                              "km": recs[-1]["dist_mm"] / 1e6, "km_b": recs[-1]["dist_b_mm"] / 1e6,
                              "events": [[r["seq"], r["name"], cpv.describe(r)] for r in recs
                                         if r["name"] in cpv.EVENTS]}
        except cpv.ChainError as e:
            expected[name] = {"ok": False, "bad_index": e.index, "error": str(e)}
    with open(os.path.join(a.out, "expected.json"), "w") as f:
        json.dump({"trusted_key": bytes(SK.verify_key).hex(), "cases": expected}, f, indent=1, ensure_ascii=False)
    print(f"{len(expected)} vectors written to {a.out}")


if __name__ == "__main__":
    main()
