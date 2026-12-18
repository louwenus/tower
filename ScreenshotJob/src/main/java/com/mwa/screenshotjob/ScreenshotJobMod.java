package com.mwa.screenshotjob;

import cpw.mods.fml.common.Mod;
import cpw.mods.fml.common.SidedProxy;
import cpw.mods.fml.common.event.FMLInitializationEvent;
import cpw.mods.fml.common.event.FMLPreInitializationEvent;

@Mod(
    modid = "screenshotjob",
    name = "Screenshot Job",
    version = "1.0.9",
    acceptableRemoteVersions = "*",
    dependencies = "after:ForgeMultipart")
public class ScreenshotJobMod {

    @SidedProxy(clientSide = "com.mwa.screenshotjob.ClientProxy", serverSide = "com.mwa.screenshotjob.CommonProxy")
    public static CommonProxy proxy;

    @Mod.EventHandler
    public void preInit(FMLPreInitializationEvent event) {
        proxy.preInit(event);
    }

    @Mod.EventHandler
    public void init(FMLInitializationEvent event) {
        proxy.init(event);
    }
}
