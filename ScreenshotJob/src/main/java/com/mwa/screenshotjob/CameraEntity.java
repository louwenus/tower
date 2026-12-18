package com.mwa.screenshotjob;

import net.minecraft.entity.EntityLivingBase;
import net.minecraft.item.ItemStack;
import net.minecraft.nbt.NBTTagCompound;
import net.minecraft.world.World;

/** Invisible render-view entity. Its posY is the camera eye height directly (getEyeHeight() == 0). */
final class CameraEntity extends EntityLivingBase {

    CameraEntity(World world) {
        super(world);
        this.noClip = true;
        this.setSize(0.1f, 0.1f);
        this.setInvisible(true);
    }

    @Override
    public float getEyeHeight() {
        return 0f;
    }

    @Override
    public ItemStack getHeldItem() {
        return null;
    }

    @Override
    public ItemStack getEquipmentInSlot(int slot) {
        return null;
    }

    @Override
    public void setCurrentItemOrArmor(int slot, ItemStack stack) {}

    @Override
    public ItemStack[] getLastActiveItems() {
        return new ItemStack[0];
    }

    @Override
    protected void entityInit() {
        super.entityInit();
    }

    @Override
    public void readEntityFromNBT(NBTTagCompound tag) {}

    @Override
    public void writeEntityToNBT(NBTTagCompound tag) {}
}
