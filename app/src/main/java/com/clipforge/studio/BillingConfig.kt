package com.clipforge.studio

object BillingConfig {
    // Live Dodo Payments checkout URL & Product ID (set after creating your $4.99 / ₹299 Dodo Payments product)
    const val PRO_CHECKOUT_URL = ""
    const val DODO_PRODUCT_ID = ""
    const val PRO_PRICE_DISPLAY = "₹299 / $4.99 Lifetime"

    // ECDSA P-256 SPKI Public Key (can ONLY verify signed Pro certificates; private key stays strictly offline)
    const val OWNER_PUBLIC_KEY_B64 =
        "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEFsgqwJnkVEIikYWnWKZuNQdFM5nslb4y/NrhIPCBcEAsleTr6iJj27azoK9jhwQUpcR9IMFNZPJxIo+D7f8YDw=="
}
