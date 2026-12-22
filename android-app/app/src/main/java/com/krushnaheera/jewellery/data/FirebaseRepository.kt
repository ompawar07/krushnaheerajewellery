package com.krushnaheera.jewellery.data

import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import kotlinx.coroutines.tasks.await

/**
 * Shared Firebase repository connecting to the EXACT SAME Cloud Firestore database
 * used by the KrushnaHeera Jewellery website.
 */
class FirebaseRepository {
    companion object {
        const val FIRESTORE_DATABASE_ID =
            "ai-studio-krushnaheerajewe-ccc2cfa8-70ce-458f-a938-899ab7360ff7"
    }

    val auth: FirebaseAuth by lazy { FirebaseAuth.getInstance() }
    val db: FirebaseFirestore by lazy {
        FirebaseFirestore.getInstance(FirebaseApp.getInstance(), FIRESTORE_DATABASE_ID)
    }

    suspend fun fetchActiveRate(): DailyMarketRate {
        val snap = db.collection("metalRates")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(5)
            .get()
            .await()

        val activeDoc = snap.documents.firstOrNull { it.getBoolean("isActive") == true }
            ?: snap.documents.firstOrNull()

        return activeDoc?.toObject(DailyMarketRate::class.java) ?: DailyMarketRate()
    }

    suspend fun fetchPublishedProducts(): List<JewelleryProduct> {
        val snap = db.collection("products")
            .whereEqualTo("published", true)
            .limit(100)
            .get()
            .await()

        return snap.documents.mapNotNull { doc ->
            doc.toObject(JewelleryProduct::class.java)?.copy(id = doc.id)
        }
    }

    suspend fun fetchMyOrders(): List<OrderSummary> {
        val uid = auth.currentUser?.uid ?: return emptyList()
        val snap = db.collection("orders")
            .whereEqualTo("userId", uid)
            .limit(50)
            .get()
            .await()

        return snap.documents.mapNotNull { doc ->
            OrderSummary(
                id = doc.id,
                orderNumber = doc.getString("orderNumber") ?: doc.id,
                status = doc.getString("status") ?: "Pending Confirmation",
                paymentStatus = doc.getString("paymentStatus") ?: "Pending",
                grandTotal = doc.getDouble("grandTotal") ?: 0.0,
                rateEffectiveDate = doc.getString("rateEffectiveDate") ?: ""
            )
        }
    }
}
