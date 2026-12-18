package com.mwa.screenshotjob;

import net.minecraftforge.common.MinecraftForge;

import cpw.mods.fml.common.FMLCommonHandler;
import cpw.mods.fml.common.event.FMLInitializationEvent;
import cpw.mods.fml.common.event.FMLPreInitializationEvent;

public class ClientProxy extends CommonProxy {

    @Override
    public void preInit(FMLPreInitializationEvent event) {
        Config.load(event.getSuggestedConfigurationFile());
    }

    @Override
    public void init(FMLInitializationEvent event) {
        FMLCommonHandler.instance().bus().register(JobManager.INSTANCE);
        FMLCommonHandler.instance().bus().register(AutoJoin.INSTANCE);
        MinecraftForge.EVENT_BUS.register(JobManager.INSTANCE);
        HttpApi.start();
    }
}
