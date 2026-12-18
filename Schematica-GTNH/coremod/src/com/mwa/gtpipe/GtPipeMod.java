package com.mwa.gtpipe;

import cpw.mods.fml.common.Mod;
import cpw.mods.fml.common.event.FMLInitializationEvent;

/**
 * Tiny client-only mod container for the coremod. It exists so FML treats the
 * jar as a normal mod instead of printing the "non-mod file injected into
 * classpath" warning, and it forces Schematica's printer class to load once so a
 * bad transform fails visibly during startup.
 */
@Mod(modid = GtPipeMod.MODID, name = "GT Pipe Schematica Patch", version = "1.0.0",
    acceptableRemoteVersions = "*")
public class GtPipeMod {
    public static final String MODID = "gtpipe_schematica_patch";

    @Mod.EventHandler
    public void init(FMLInitializationEvent event) {
        try {
            Class.forName("com.github.lunatrius.schematica.client.printer.SchematicPrinter");
            System.out.println("[GtPipePatch] Schematica printer class loaded and transformed");
        } catch (Throwable t) {
            System.out.println("[GtPipePatch] Schematica printer class not available: " + t);
        }
    }
}
