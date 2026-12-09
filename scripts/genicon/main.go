package main

import (
	"bytes"
	"encoding/binary"
	"flag"
	"fmt"
	"os"

	"uploaderplus/internal/desktop"
)

const (
	rtIcon      = 3
	rtGroupIcon = 14
	rtManifest  = 24
	langENUS    = 0x0409

	machineAMD64 = 0x8664
	machine386   = 0x014C
	machineARM64 = 0xAA64

	relocAMD64Addr32NB = 0x0003
	reloc386Dir32NB    = 0x0007
	relocARM64Addr32NB = 0x0002
)

const appManifestXML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <assemblyIdentity type="win32" name="com.uploaderplus.desktop" version="2.0.0.0"/>
  <description>Uploader Plus — Multi-Protocol Download Engine &amp; Cloud Automation Control Plane</description>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
    <security>
      <requestedPrivileges>
        <requestedExecutionLevel level="asInvoker" uiAccess="false"/>
      </requestedPrivileges>
    </security>
  </trustInfo>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}"/>
      <supportedOS Id="{1f676c76-80e1-4239-95bb-83d0f6d0da78}"/>
      <supportedOS Id="{4a2f28e3-53b9-4441-ba9c-d69d4a4a6e38}"/>
      <supportedOS Id="{35138b9a-5d96-4fbd-8e2d-a2440225f93a}"/>
      <supportedOS Id="{e2011457-1546-43c5-a5fe-008deee3d3f0}"/>
    </application>
  </compatibility>
  <dependency>
    <dependentAssembly>
      <assemblyIdentity type="win32" name="Microsoft.Windows.Common-Controls" version="6.0.0.0" processorArchitecture="*" publicKeyToken="6595b64144ccf1df" language="*"/>
    </dependentAssembly>
  </dependency>
  <application xmlns="urn:schemas-microsoft-com:asm.v3">
    <windowsSettings>
      <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true/pm</dpiAware>
      <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2, PerMonitor</dpiAwareness>
      <longPathAware xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">true</longPathAware>
    </windowsSettings>
  </application>
</assembly>
`

type iconImage struct {
	size int
	id   uint16
	png  []byte
}

func main() {
	outSyso := flag.String("out", "rsrc_windows_amd64.syso", "Output Windows COFF .syso resource file path")
	outICO := flag.String("ico", "", "Optional output .ico file path")
	arch := flag.String("arch", "amd64", "Target Windows architecture: amd64, 386, arm64")
	flag.Parse()

	sizes := []int{16, 24, 32, 48, 64, 128, 256}
	icons := make([]iconImage, 0, len(sizes))
	for i, sz := range sizes {
		icons = append(icons, iconImage{
			size: sz,
			id:   uint16(i + 1),
			png:  desktop.RenderAppIconPNG(sz),
		})
	}

	if *outICO != "" {
		icoBytes := buildICO(icons)
		if err := os.WriteFile(*outICO, icoBytes, 0o644); err != nil {
			fmt.Fprintf(os.Stderr, "failed to write %s: %v\n", *outICO, err)
			os.Exit(1)
		}
	}

	sysoBytes, err := buildIconSyso(icons, *arch)
	if err != nil {
		fmt.Fprintf(os.Stderr, "failed to build syso: %v\n", err)
		os.Exit(1)
	}
	if err := os.WriteFile(*outSyso, sysoBytes, 0o644); err != nil {
		fmt.Fprintf(os.Stderr, "failed to write %s: %v\n", *outSyso, err)
		os.Exit(1)
	}
}

func buildICO(icons []iconImage) []byte {
	var buf bytes.Buffer
	// ICONDIR header (6 bytes)
	_ = binary.Write(&buf, binary.LittleEndian, uint16(0)) // reserved
	_ = binary.Write(&buf, binary.LittleEndian, uint16(1)) // type = 1 (ICO)
	_ = binary.Write(&buf, binary.LittleEndian, uint16(len(icons)))

	offset := uint32(6 + len(icons)*16)
	for _, ic := range icons {
		dim := uint8(ic.size)
		if ic.size >= 256 {
			dim = 0
		}
		buf.Write([]byte{dim, dim, 0, 0})
		_ = binary.Write(&buf, binary.LittleEndian, uint16(1))
		_ = binary.Write(&buf, binary.LittleEndian, uint16(32))
		_ = binary.Write(&buf, binary.LittleEndian, uint32(len(ic.png)))
		_ = binary.Write(&buf, binary.LittleEndian, offset)
		offset += uint32(len(ic.png))
	}
	for _, ic := range icons {
		buf.Write(ic.png)
	}
	return buf.Bytes()
}

func buildGroupIconResource(icons []iconImage) []byte {
	var buf bytes.Buffer
	// GRPICONDIR header (6 bytes)
	_ = binary.Write(&buf, binary.LittleEndian, uint16(0))
	_ = binary.Write(&buf, binary.LittleEndian, uint16(1))
	_ = binary.Write(&buf, binary.LittleEndian, uint16(len(icons)))

	// GRPICONDIRENTRY (14 bytes each)
	for _, ic := range icons {
		dim := uint8(ic.size)
		if ic.size >= 256 {
			dim = 0
		}
		buf.Write([]byte{dim, dim, 0, 0})
		_ = binary.Write(&buf, binary.LittleEndian, uint16(1))            // Planes
		_ = binary.Write(&buf, binary.LittleEndian, uint16(32))           // BitCount
		_ = binary.Write(&buf, binary.LittleEndian, uint32(len(ic.png)))  // BytesInRes
		_ = binary.Write(&buf, binary.LittleEndian, ic.id)                // nID
	}
	return buf.Bytes()
}

type resLeaf struct {
	id   uint32
	data []byte
}

type resTypeGroup struct {
	typeID uint32
	leaves []resLeaf
}

// buildIconSyso constructs a valid Windows COFF object (.syso) containing an .rsrc section
// with RT_ICON and RT_GROUP_ICON resources so `go build` embeds the icon into the output .exe.
func buildIconSyso(icons []iconImage, arch string) ([]byte, error) {
	var machine uint16
	var relocType uint16
	switch arch {
	case "amd64", "":
		machine = machineAMD64
		relocType = relocAMD64Addr32NB
	case "386":
		machine = machine386
		relocType = reloc386Dir32NB
	case "arm64":
		machine = machineARM64
		relocType = relocARM64Addr32NB
	default:
		return nil, fmt.Errorf("unsupported arch %q", arch)
	}

	iconLeaves := make([]resLeaf, 0, len(icons))
	for _, ic := range icons {
		iconLeaves = append(iconLeaves, resLeaf{id: uint32(ic.id), data: ic.png})
	}
	groups := []resTypeGroup{
		{typeID: rtIcon, leaves: iconLeaves},
		{typeID: rtGroupIcon, leaves: []resLeaf{{id: 1, data: buildGroupIconResource(icons)}}},
		{typeID: rtManifest, leaves: []resLeaf{{id: 1, data: []byte(appManifestXML)}}},
	}

	rsrc, relocOffsets := buildRsrcSection(groups)

	const (
		coffHeaderSize    = 20
		sectionHeaderSize = 40
		rawDataOffset     = coffHeaderSize + sectionHeaderSize
	)

	relocOffset := uint32(rawDataOffset + len(rsrc))
	symTableOffset := relocOffset + uint32(len(relocOffsets)*10)

	var out bytes.Buffer

	// 1. COFF File Header (20 bytes)
	_ = binary.Write(&out, binary.LittleEndian, machine)
	_ = binary.Write(&out, binary.LittleEndian, uint16(1))             // NumberOfSections
	_ = binary.Write(&out, binary.LittleEndian, uint32(0))             // TimeDateStamp
	_ = binary.Write(&out, binary.LittleEndian, symTableOffset)        // PointerToSymbolTable
	_ = binary.Write(&out, binary.LittleEndian, uint32(1))             // NumberOfSymbols
	_ = binary.Write(&out, binary.LittleEndian, uint16(0))             // SizeOfOptionalHeader
	_ = binary.Write(&out, binary.LittleEndian, uint16(0))             // Characteristics

	// 2. Section Header ".rsrc" (40 bytes)
	var secName [8]byte
	copy(secName[:], ".rsrc")
	out.Write(secName[:])
	_ = binary.Write(&out, binary.LittleEndian, uint32(0))                      // VirtualSize
	_ = binary.Write(&out, binary.LittleEndian, uint32(0))                      // VirtualAddress
	_ = binary.Write(&out, binary.LittleEndian, uint32(len(rsrc)))              // SizeOfRawData
	_ = binary.Write(&out, binary.LittleEndian, uint32(rawDataOffset))          // PointerToRawData
	_ = binary.Write(&out, binary.LittleEndian, relocOffset)                    // PointerToRelocations
	_ = binary.Write(&out, binary.LittleEndian, uint32(0))                      // PointerToLinenumbers
	_ = binary.Write(&out, binary.LittleEndian, uint16(len(relocOffsets)))      // NumberOfRelocations
	_ = binary.Write(&out, binary.LittleEndian, uint16(0))                      // NumberOfLinenumbers
	_ = binary.Write(&out, binary.LittleEndian, uint32(0x40000040))             // INITIALIZED_DATA | MEM_READ

	// 3. Raw .rsrc section data
	out.Write(rsrc)

	// 4. Relocations (10 bytes each) — every IMAGE_RESOURCE_DATA_ENTRY.OffsetToData relative to .rsrc
	for _, off := range relocOffsets {
		_ = binary.Write(&out, binary.LittleEndian, off)       // VirtualAddress (offset within .rsrc)
		_ = binary.Write(&out, binary.LittleEndian, uint32(0)) // SymbolTableIndex (symbol 0 = .rsrc)
		_ = binary.Write(&out, binary.LittleEndian, relocType) // Type
	}

	// 5. Symbol Table: single static section symbol ".rsrc" (18 bytes)
	out.Write(secName[:])
	_ = binary.Write(&out, binary.LittleEndian, uint32(0)) // Value
	_ = binary.Write(&out, binary.LittleEndian, int16(1))  // SectionNumber (1-based)
	_ = binary.Write(&out, binary.LittleEndian, uint16(0)) // Type
	out.WriteByte(3)                                       // StorageClass = IMAGE_SYM_CLASS_STATIC
	out.WriteByte(0)                                       // NumberOfAuxSymbols

	// 6. Empty String Table (4-byte length = 4)
	_ = binary.Write(&out, binary.LittleEndian, uint32(4))

	return out.Bytes(), nil
}

func buildRsrcSection(groups []resTypeGroup) ([]byte, []uint32) {
	// Layout inside .rsrc:
	// [Root Dir] [Level-2 Type Dirs...] [Level-3 Lang Dirs...] [Data Entries...] [Raw Payloads (4-byte aligned)...]
	const (
		dirHeaderSize = 16
		dirEntrySize  = 8
		dataEntrySize = 16
		subdirBit     = uint32(0x80000000)
	)

	rootSize := dirHeaderSize + len(groups)*dirEntrySize

	level2Offsets := make([]uint32, len(groups))
	cursor := uint32(rootSize)
	totalLeaves := 0
	for i, g := range groups {
		level2Offsets[i] = cursor
		cursor += uint32(dirHeaderSize + len(g.leaves)*dirEntrySize)
		totalLeaves += len(g.leaves)
	}

	level3Offsets := make([]uint32, totalLeaves)
	for i := 0; i < totalLeaves; i++ {
		level3Offsets[i] = cursor
		cursor += uint32(dirHeaderSize + dirEntrySize) // 1 language entry per leaf
	}

	dataEntryOffsets := make([]uint32, totalLeaves)
	for i := 0; i < totalLeaves; i++ {
		dataEntryOffsets[i] = cursor
		cursor += dataEntrySize
	}

	payloadOffsets := make([]uint32, totalLeaves)
	leafIdx := 0
	for _, g := range groups {
		for _, leaf := range g.leaves {
			// Align each payload to 4 bytes
			cursor = (cursor + 3) &^ 3
			payloadOffsets[leafIdx] = cursor
			cursor += uint32(len(leaf.data))
			leafIdx++
		}
	}
	totalSize := (cursor + 3) &^ 3

	buf := make([]byte, totalSize)
	putDirHeader := func(off uint32, idEntries uint16) {
		binary.LittleEndian.PutUint16(buf[off+12:], 0)         // NumberOfNamedEntries
		binary.LittleEndian.PutUint16(buf[off+14:], idEntries) // NumberOfIdEntries
	}
	putDirEntry := func(off uint32, id, target uint32) {
		binary.LittleEndian.PutUint32(buf[off:], id)
		binary.LittleEndian.PutUint32(buf[off+4:], target)
	}

	// Write Root Directory
	putDirHeader(0, uint16(len(groups)))
	for i, g := range groups {
		putDirEntry(uint32(dirHeaderSize+i*dirEntrySize), g.typeID, level2Offsets[i]|subdirBit)
	}

	// Write Level 2 (IDs), Level 3 (Lang), Data Entries, and Payloads
	relocOffsets := make([]uint32, 0, totalLeaves)
	leafIdx = 0
	for i, g := range groups {
		l2 := level2Offsets[i]
		putDirHeader(l2, uint16(len(g.leaves)))
		for j, leaf := range g.leaves {
			l3 := level3Offsets[leafIdx]
			de := dataEntryOffsets[leafIdx]
			po := payloadOffsets[leafIdx]

			putDirEntry(l2+uint32(dirHeaderSize+j*dirEntrySize), leaf.id, l3|subdirBit)

			putDirHeader(l3, 1)
			putDirEntry(l3+dirHeaderSize, langENUS, de)

			binary.LittleEndian.PutUint32(buf[de:], po)
			binary.LittleEndian.PutUint32(buf[de+4:], uint32(len(leaf.data)))
			relocOffsets = append(relocOffsets, de)

			copy(buf[po:], leaf.data)
			leafIdx++
		}
	}

	return buf, relocOffsets
}
