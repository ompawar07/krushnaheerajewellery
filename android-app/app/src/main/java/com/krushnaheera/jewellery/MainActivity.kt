package com.krushnaheera.jewellery

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.krushnaheera.jewellery.data.*
import com.krushnaheera.jewellery.ui.GoldLight
import com.krushnaheera.jewellery.ui.Ivory
import com.krushnaheera.jewellery.ui.KrushnaHeeraTheme
import com.krushnaheera.jewellery.ui.Obsidian
import java.text.NumberFormat
import java.util.Locale

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val repository = FirebaseRepository()
        setContent {
            KrushnaHeeraTheme {
                KrushnaHeeraApp(repository)
            }
        }
    }
}

private fun formatInr(amount: Double): String {
    val fmt = NumberFormat.getCurrencyInstance(Locale("en", "IN"))
    fmt.maximumFractionDigits = 0
    return fmt.format(amount)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun KrushnaHeeraApp(repository: FirebaseRepository) {
    var activeRate by remember { mutableStateOf(DailyMarketRate()) }
    var products by remember { mutableStateOf<List<JewelleryProduct>>(emptyList()) }
    var selectedGroup by remember { mutableStateOf("all") }
    var statusMessage by remember { mutableStateOf("Loading live catalogue...") }
    val context = LocalContext.current

    LaunchedEffect(Unit) {
        try {
            activeRate = repository.fetchActiveRate()
            products = repository.fetchPublishedProducts()
            statusMessage = if (products.isEmpty()) {
                "Connect Firebase and initialize products from the Web Admin Dashboard."
            } else {
                ""
            }
        } catch (e: Exception) {
            statusMessage = "Add google-services.json from Firebase Console to sync live data."
        }
    }

    val filtered = remember(products, selectedGroup) {
        if (selectedGroup == "all") products else products.filter { it.group == selectedGroup }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("KrushnaHeera", color = GoldLight, fontWeight = FontWeight.SemiBold) },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Obsidian)
            )
        },
        containerColor = Ivory
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            // Active Daily Market Rate Strip
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Obsidian)
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                RatePill("24K", formatInr(activeRate.gold24kPerGram))
                RatePill("22K", formatInr(activeRate.gold22kPerGram))
                RatePill("18K", formatInr(activeRate.gold18kPerGram))
                RatePill("Silver", formatInr(activeRate.silverPerGram))
            }

            // Category Filter Tabs
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf("all" to "All", "gold" to "Gold", "silver" to "Silver", "diamond" to "Diamond").forEach { (id, label) ->
                    FilterChip(
                        selected = selectedGroup == id,
                        onClick = { selectedGroup = id },
                        label = { Text(label) }
                    )
                }
            }

            if (statusMessage.isNotEmpty()) {
                Text(
                    text = statusMessage,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                    style = MaterialTheme.typography.bodySmall
                )
            }

            LazyColumn(
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.weight(1f)
            ) {
                items(filtered) { product ->
                    val breakdown = PriceCalculator.calculate(product, activeRate)
                    Card(
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(product.categoryName, style = MaterialTheme.typography.labelSmall)
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(product.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text("${product.purity} · Net ${product.netWeightGrams} g", style = MaterialTheme.typography.bodySmall)
                            Spacer(modifier = Modifier.height(8.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(formatInr(breakdown.finalPrice), fontWeight = FontWeight.Bold)
                                TextButton(onClick = {
                                    val msg = Uri.encode("Hello KrushnaHeera Jewellery, I want to enquire about ${product.name} (${product.sku}) — ${formatInr(breakdown.finalPrice)}")
                                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/919960208681?text=$msg")))
                                }) {
                                    Text("WhatsApp Enquiry")
                                }
                            }
                        }
                    }
                }
            }

            // Direct Contact Footer Bar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Obsidian)
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("Satish Pawar · 9960208681", color = Ivory, style = MaterialTheme.typography.labelSmall)
                TextButton(onClick = {
                    context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:+919960208681")))
                }) {
                    Text("Call Store", color = GoldLight)
                }
            }
        }
    }
}

@Composable
private fun RatePill(label: String, value: String) {
    Column {
        Text(label, color = Color(0xFFB8AE9E), style = MaterialTheme.typography.labelSmall)
        Text(value, color = GoldLight, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodyMedium)
    }
}
