package com.krushnaheera.jewellery.data

data class DailyMarketRate(
    val id: String = "",
    val gold24kPerGram: Double = 9820.0,
    val gold22kPerGram: Double = 9000.0,
    val gold18kPerGram: Double = 7365.0,
    val silverPerGram: Double = 102.0,
    val effectiveDate: String = "Reference Rate",
    val effectiveTime: String = "10:30 AM IST",
    val isActive: Boolean = true
)

data class JewelleryProduct(
    val id: String = "",
    val sku: String = "",
    val name: String = "",
    val group: String = "gold",
    val categoryName: String = "",
    val metalType: String = "GOLD",
    val purity: String = "22K",
    val grossWeightGrams: Double = 0.0,
    val netWeightGrams: Double = 0.0,
    val stoneWeightGrams: Double = 0.0,
    val basePrice: Double = 0.0,
    val makingChargeType: String = "PERCENT",
    val makingChargeValue: Double = 10.0,
    val stoneCharges: Double = 0.0,
    val otherCharges: Double = 0.0,
    val gstRatePercent: Double = 3.0,
    val stockQuantity: Int = 0,
    val imageUrl: String = "",
    val description: String = "",
    val published: Boolean = true
)

data class PriceBreakdown(
    val metalRateUsed: Double,
    val metalValue: Double,
    val makingCharges: Double,
    val stoneCharges: Double,
    val otherCharges: Double,
    val subtotal: Double,
    val gstAmount: Double,
    val finalPrice: Double
)

data class OrderSummary(
    val id: String = "",
    val orderNumber: String = "",
    val status: String = "Pending Confirmation",
    val paymentStatus: String = "Pending",
    val grandTotal: Double = 0.0,
    val rateEffectiveDate: String = ""
)
