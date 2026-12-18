package com.mwa.gtpipe;

import java.util.Map;

import cpw.mods.fml.relauncher.IFMLLoadingPlugin;

/**
 * Client-only coremod that teaches the installed Schematica 1.13.4-GTNH printer
 * about GregTech pipes without replacing the Schematica jar.
 *
 * <p>It injects one call at the start of {@code SchematicPrinter.printCell}. The
 * helper compares the schematic pipe tile's saved {@code mConnections} byte with
 * the world pipe tile and sends ordinary wrench right-click packets for the
 * differing sides. No server-side mod is involved.</p>
 */
@IFMLLoadingPlugin.Name("GtPipeSchematicaPatch")
@IFMLLoadingPlugin.MCVersion("1.7.10")
public class GtPipeCorePlugin implements IFMLLoadingPlugin {

    @Override
    public String[] getASMTransformerClass() {
        return new String[] { GtPipeTransformer.class.getName() };
    }

    @Override
    public String getModContainerClass() {
        return null;
    }

    @Override
    public String getSetupClass() {
        return null;
    }

    @Override
    public void injectData(Map<String, Object> data) {}

    @Override
    public String getAccessTransformerClass() {
        return null;
    }
}
