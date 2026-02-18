'use client'

import FingerprintJS from '@fingerprintjs/fingerprintjs'

let cachedFingerprint: string | null = null

export async function getFingerprint(): Promise<string> {
  // Return cached value if already computed this session
  if (cachedFingerprint) return cachedFingerprint

  // Check sessionStorage first (survives page navigation, not tab close)
  if (typeof window !== 'undefined') {
    const stored = sessionStorage.getItem('valid_fp')
    if (stored) {
      cachedFingerprint = stored
      return stored
    }
  }

  // Generate fresh fingerprint
  const fp = await FingerprintJS.load()
  const result = await fp.get()
  const fingerprint = result.visitorId

  // Cache in memory and sessionStorage
  cachedFingerprint = fingerprint
  if (typeof window !== 'undefined') {
    sessionStorage.setItem('valid_fp', fingerprint)
  }

  return fingerprint
}
