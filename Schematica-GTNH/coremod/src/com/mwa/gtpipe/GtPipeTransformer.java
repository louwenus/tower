package com.mwa.gtpipe;

import org.objectweb.asm.ClassReader;
import org.objectweb.asm.ClassVisitor;
import org.objectweb.asm.ClassWriter;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;

import net.minecraft.launchwrapper.IClassTransformer;

/**
 * Adds a {@code GtPipeSupport.prePrint(this, interaction, x, y, z);} call at the top
 * of {@code SchematicPrinter.printCell(PrinterInteraction,int,int,int)}. It is purely
 * additive: the helper sends wrench clicks and sets the printer's retry delay, then
 * the normal placement/matching flow continues.
 *
 * <p>The method is private and the class is not part of this jar, so no compile
 * dependency on Schematica is needed. If Schematica is absent or a different
 * version is installed, the class name/descriptor simply does not match and the
 * transformer is a no-op.</p>
 */
public class GtPipeTransformer implements IClassTransformer {

    private static final String TARGET = "com/github/lunatrius/schematica/client/printer/SchematicPrinter";
    private static final String TARGET_DOT = "com.github.lunatrius.schematica.client.printer.SchematicPrinter";
    private static final String PRINT_CELL_DESC =
        "(Lcom/github/lunatrius/schematica/client/printer/PrinterInteraction;III)Z";

    @Override
    public byte[] transform(String name, String transformedName, byte[] basicClass) {
        if (basicClass == null || !(TARGET.equals(name) || TARGET_DOT.equals(name))) return basicClass;
        try {
            ClassReader reader = new ClassReader(basicClass);
            ClassWriter writer = new ClassWriter(ClassWriter.COMPUTE_MAXS);
            reader.accept(new ClassVisitor(Opcodes.ASM5, writer) {
                @Override
                public MethodVisitor visitMethod(int access, String methodName, String descriptor,
                    String signature, String[] exceptions) {
                    MethodVisitor mv = super.visitMethod(access, methodName, descriptor, signature, exceptions);
                    if (!"printCell".equals(methodName) || !PRINT_CELL_DESC.equals(descriptor)) return mv;
                    return new MethodVisitor(Opcodes.ASM5, mv) {
                        @Override
                        public void visitCode() {
                            super.visitCode();
                            // Purely additive, no branch: if the cell is a GT pipe that needs
                            // connection work, the helper sends wrench clicks and sets the
                            // printer's own retry delay. The normal printCell flow continues.
                            mv.visitVarInsn(Opcodes.ALOAD, 0); // SchematicPrinter
                            mv.visitVarInsn(Opcodes.ALOAD, 1); // PrinterInteraction
                            mv.visitVarInsn(Opcodes.ILOAD, 2); // x
                            mv.visitVarInsn(Opcodes.ILOAD, 3); // y
                            mv.visitVarInsn(Opcodes.ILOAD, 4); // z
                            mv.visitMethodInsn(Opcodes.INVOKESTATIC, "com/mwa/gtpipe/GtPipeSupport",
                                "prePrint", "(Ljava/lang/Object;Ljava/lang/Object;III)V", false);
                        }
                    };
                }
            }, ClassReader.EXPAND_FRAMES);
            return writer.toByteArray();
        } catch (Throwable t) {
            System.out.println("[GtPipePatch] failed to transform SchematicPrinter: " + t);
            t.printStackTrace();
            return basicClass;
        }
    }
}
