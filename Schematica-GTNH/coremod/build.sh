#!/bin/sh
# Build the standalone Schematica GT-pipe coremod without Gradle/network access.
# Requires JDK 17+ and the local Forge 1.7.10 universal jar, asm-debug-all and
# launchwrapper jars (the paths below match this machine's PrismLauncher/Gradle cache).
set -eu
cd "$(dirname "$0")"
JDK="${JAVA_HOME:-$HOME/.gradle/jdks/azul_systems__inc_-17-amd64-linux.2}"
FORGE="$HOME/.local/share/PrismLauncher/libraries/net/minecraftforge/forge/1.7.10-10.13.4.1614-1.7.10/forge-1.7.10-10.13.4.1614-1.7.10-universal.jar"
ASM="$HOME/.gradle/caches/modules-2/files-2.1/org.ow2.asm/asm-debug-all/5.0.3/f9e364ae2a66ce2a543012a4668856e84e5dab74/asm-debug-all-5.0.3.jar"
LW="$HOME/.gradle/caches/modules-2/files-2.1/net.minecraft/launchwrapper/1.12/111e7bea9c968cdb3d06ef4632bf7ff0824d0f36/launchwrapper-1.12.jar"
rm -rf out
mkdir -p out
"$JDK/bin/javac" --release 8 -cp "$FORGE:$ASM:$LW" -d out src/com/mwa/gtpipe/*.java
cat > out/manifest.txt <<'EOF'
Manifest-Version: 1.0
FMLCorePlugin: com.mwa.gtpipe.GtPipeCorePlugin
FMLCorePluginContainsFMLMod: true
EOF
(cd out && jar cfm ../gtpipe-schematica-patch-1.0.0.jar manifest.txt com)
cp gtpipe-schematica-patch-1.0.0.jar ..
echo "built gtpipe-schematica-patch-1.0.0.jar"
