package com.krushnaheera.jewellery.data

import kotlin.math.roundToLong

object PriceCalculator {
    fun calculate(product: JewelleryProduct, rates: DailyMarketRate): PriceBreakdown {
        val ratePerGram = when {
            product.metalType == "ARTIFICIAL" -> 0.0
            product.metalType == "SILVER" && product.purity == "925 Silver" -> rates.silverPerGram * 0.925
            product.metalType == "SILVER" -> rates.silverPerGram
            product.purity == "24K" -> rates.gold24kPerGram
            product.purity == "18K" -> rates.gold18kPerGram
            else -> rates.gold22kPerGram
        }

        val metalValue = if (product.metalType == "ARTIFICIAL") {
            product.basePrice.roundToLong().toDouble()
        } else {
            (product.netWeightGrams * ratePerGram).roundToLong().toDouble()
        }

        val makingCharges = if (product.makingChargeType == "PERCENT") {
            (metalValue * product.makingChargeValue / 100.0).roundToLong().toDouble()
        } else {
            product.makingChargeValue.roundToLong().toDouble()
        }

        val stoneCharges = product.stoneCharges.roundToLong().toDouble()
        val otherCharges = product.otherCharges.roundToLong().toDouble()
        val subtotal = metalValue + makingCharges + stoneCharges + otherCharges
        val gstAmount = (subtotal * product.gstRatePercent / 100.0).roundToLong().toDouble()
        val finalPrice = subtotal + gstAmount

        return PriceBreakdown(
            metalRateUsed = ratePerGram,
            metalValue = metalValue,
            makingCharges = makingCharges,
            stoneCharges = stoneCharges,
            otherCharges = otherCharges,
            subtotal = subtotal,
            gstAmount = gstAmount,
            finalPrice = finalPrice
        )
    }
}
