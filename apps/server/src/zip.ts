/**
 * Archive ZIP écrite au fil de l'eau : chaque fichier part dès qu'il est lu,
 * sans tout garder en mémoire. Les textes sont compressés (deflate), les
 * images déjà compressées (WebP, JPEG, PNG) sont stockées telles quelles.
 *
 * Format ZIP classique (pas de ZIP64) : 65 535 fichiers et 4 Go au plus,
 * bien au-delà d'une sauvegarde de journal.
 */
import { deflateRawSync } from "node:zlib";

export type ZipFile = {
	/** Chemin dans l'archive, avec des « / ». */
	name: string;
	data: Uint8Array;
	/** Compresser (textes) ou stocker tel quel (images). */
	compress?: boolean;
	date?: Date;
};

const MAX_U32 = 0xffffffff;
const MAX_ENTRIES = 0xffff;
/** Bit 11 : noms de fichiers en UTF-8. */
const UTF8 = 0x0800;

const encoder = new TextEncoder();

/** Date et heure au format MS-DOS (heure locale du serveur, sans fuseau). */
function dosDateTime(d: Date) {
	const year = Math.min(2107, Math.max(1980, d.getFullYear()));
	return {
		time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
		date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
	};
}

type Entry = {
	name: Uint8Array;
	method: number;
	time: number;
	date: number;
	crc: number;
	size: number;
	csize: number;
	offset: number;
};

function localHeader(e: Entry) {
	const b = new Uint8Array(30 + e.name.length);
	const v = new DataView(b.buffer);
	v.setUint32(0, 0x04034b50, true);
	v.setUint16(4, 20, true);
	v.setUint16(6, UTF8, true);
	v.setUint16(8, e.method, true);
	v.setUint16(10, e.time, true);
	v.setUint16(12, e.date, true);
	v.setUint32(14, e.crc, true);
	v.setUint32(18, e.csize, true);
	v.setUint32(22, e.size, true);
	v.setUint16(26, e.name.length, true);
	v.setUint16(28, 0, true);
	b.set(e.name, 30);
	return b;
}

function centralHeader(e: Entry) {
	const b = new Uint8Array(46 + e.name.length);
	const v = new DataView(b.buffer);
	v.setUint32(0, 0x02014b50, true);
	v.setUint16(4, 20, true);
	v.setUint16(6, 20, true);
	v.setUint16(8, UTF8, true);
	v.setUint16(10, e.method, true);
	v.setUint16(12, e.time, true);
	v.setUint16(14, e.date, true);
	v.setUint32(16, e.crc, true);
	v.setUint32(20, e.csize, true);
	v.setUint32(24, e.size, true);
	v.setUint16(28, e.name.length, true);
	// 30-45 : extra, commentaire, disque, attributs : vides.
	v.setUint32(42, e.offset, true);
	b.set(e.name, 46);
	return b;
}

function endOfCentral(count: number, size: number, offset: number) {
	const b = new Uint8Array(22);
	const v = new DataView(b.buffer);
	v.setUint32(0, 0x06054b50, true);
	v.setUint16(8, count, true);
	v.setUint16(10, count, true);
	v.setUint32(12, size, true);
	v.setUint32(16, offset, true);
	return b;
}

/** Archive ZIP des fichiers fournis, envoyée au fur et à mesure. */
export function zipStream(files: AsyncIterable<ZipFile>) {
	const iterator = files[Symbol.asyncIterator]();
	const entries: Entry[] = [];
	let offset = 0;

	return new ReadableStream<Uint8Array>({
		async pull(controller) {
			const next = await iterator.next();
			if (next.done) {
				const central = entries.map(centralHeader);
				const size = central.reduce((n, b) => n + b.length, 0);
				for (const b of central) controller.enqueue(b);
				controller.enqueue(endOfCentral(entries.length, size, offset));
				controller.close();
				return;
			}
			const file = next.value;
			const body = file.compress ? deflateRawSync(file.data) : file.data;
			const { time, date } = dosDateTime(file.date ?? new Date());
			const entry: Entry = {
				name: encoder.encode(file.name),
				method: file.compress ? 8 : 0,
				time,
				date,
				crc: Bun.hash.crc32(file.data),
				size: file.data.length,
				csize: body.length,
				offset,
			};
			const header = localHeader(entry);
			offset += header.length + body.length;
			if (entries.length >= MAX_ENTRIES || offset > MAX_U32)
				throw new Error("Archive trop volumineuse.");
			entries.push(entry);
			controller.enqueue(header);
			controller.enqueue(body);
		},
		async cancel() {
			await iterator.return?.();
		},
	});
}
