package com.krushnaheera.jewellery.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val Obsidian = Color(0xFF0C0B09)
val Gold = Color(0xFFC5A059)
val GoldLight = Color(0xFFE2C78B)
val Ivory = Color(0xFFF8F5EE)
val IvorySoft = Color(0xFFEFEAE0)
val Ink = Color(0xFF171410)

private val KrushnaHeeraColorScheme = lightColorScheme(
    primary = Obsidian,
    onPrimary = Ivory,
    secondary = Gold,
    onSecondary = Obsidian,
    background = Ivory,
    onBackground = Ink,
    surface = Color.White,
    onSurface = Ink,
    surfaceVariant = IvorySoft,
    onSurfaceVariant = Ink
)

@Composable
fun KrushnaHeeraTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = KrushnaHeeraColorScheme,
        content = content
    )
}
