package com.neotalkie.device;

import java.math.BigInteger;
import java.security.SecureRandom;
import java.util.Arrays;

/** Pure-Java RFC 7748 X25519 scalar multiplication for Android 5.1+ and host tests. */
final class X25519 {
  private static final BigInteger P = BigInteger.ONE.shiftLeft(255).subtract(BigInteger.valueOf(19));
  private static final BigInteger P_MINUS_2 = P.subtract(BigInteger.valueOf(2));
  private static final BigInteger A24 = BigInteger.valueOf(121665);
  static final byte[] BASEPOINT = new byte[32];
  static { BASEPOINT[0] = 9; }

  static byte[] generatePrivateKey() {
    byte[] key = new byte[32];
    new SecureRandom().nextBytes(key);
    return key;
  }

  static byte[] publicFromPrivate(byte[] privateKey) {
    return scalarmult(privateKey, BASEPOINT);
  }

  static byte[] scalarmult(byte[] scalarBytes, byte[] uBytes) {
    if (scalarBytes == null || scalarBytes.length != 32 || uBytes == null || uBytes.length != 32) {
      throw new IllegalArgumentException("X25519 inputs must be 32 bytes");
    }
    byte[] k = Arrays.copyOf(scalarBytes, 32);
    k[0] &= (byte) 248;
    k[31] &= (byte) 127;
    k[31] |= (byte) 64;

    BigInteger x1 = decodeU(uBytes);
    BigInteger x2 = BigInteger.ONE;
    BigInteger z2 = BigInteger.ZERO;
    BigInteger x3 = x1;
    BigInteger z3 = BigInteger.ONE;
    int swap = 0;

    for (int t = 254; t >= 0; t--) {
      int kt = (k[t >>> 3] >>> (t & 7)) & 1;
      swap ^= kt;
      if (swap != 0) {
        BigInteger tmp = x2; x2 = x3; x3 = tmp;
        tmp = z2; z2 = z3; z3 = tmp;
      }
      swap = kt;

      BigInteger a = mod(x2.add(z2));
      BigInteger aa = mod(a.multiply(a));
      BigInteger b = mod(x2.subtract(z2));
      BigInteger bb = mod(b.multiply(b));
      BigInteger e = mod(aa.subtract(bb));
      BigInteger c = mod(x3.add(z3));
      BigInteger d = mod(x3.subtract(z3));
      BigInteger da = mod(d.multiply(a));
      BigInteger cb = mod(c.multiply(b));

      BigInteger sum = mod(da.add(cb));
      BigInteger diff = mod(da.subtract(cb));
      x3 = mod(sum.multiply(sum));
      z3 = mod(x1.multiply(mod(diff.multiply(diff))));
      x2 = mod(aa.multiply(bb));
      z2 = mod(e.multiply(mod(aa.add(mod(A24.multiply(e))))));
    }

    if (swap != 0) {
      BigInteger tmp = x2; x2 = x3; x3 = tmp;
      tmp = z2; z2 = z3; z3 = tmp;
    }

    BigInteger out = mod(x2.multiply(z2.modPow(P_MINUS_2, P)));
    Arrays.fill(k, (byte) 0);
    return encodeLittleEndian(out);
  }

  static boolean isAllZero(byte[] data) {
    int acc = 0;
    for (byte b : data) acc |= (b & 0xff);
    return acc == 0;
  }

  private static BigInteger mod(BigInteger v) {
    BigInteger r = v.mod(P);
    return r.signum() < 0 ? r.add(P) : r;
  }

  private static BigInteger decodeU(byte[] uBytes) {
    byte[] be = new byte[32];
    for (int i = 0; i < 32; i++) be[31 - i] = uBytes[i];
    be[0] &= 0x7f;
    return new BigInteger(1, be).mod(P);
  }

  private static byte[] encodeLittleEndian(BigInteger value) {
    byte[] be = value.toByteArray();
    byte[] le = new byte[32];
    int len = Math.min(32, be.length);
    for (int i = 0; i < len; i++) {
      le[i] = be[be.length - 1 - i];
    }
    return le;
  }
}
