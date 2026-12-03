/**
 * Captures d'écran des trades, côté navigateur : l'image est réduite et
 * recompressée avant l'envoi (plus légère, et sans ses métadonnées : appareil,
 * position GPS…). Le serveur la garde et ne la montre qu'à son propriétaire.
 */

const SERVER = (process.env.NEXT_PUBLIC_SERVER_URL ?? "").replace(/\/$/, "");

/** Mêmes limites que le serveur (packages/api/src/captures.ts). */
export const MAX_CAPTURES = 6;
const MAX_SIDE = 2560;

export const captureUrl = (id: string) => `${SERVER}/api/captures/${id}`;

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
	new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/** Réduit l'image (2560 px au plus) et la réencode en WebP, ou en JPEG si le navigateur ne sait pas. */
export async function compressImage(file: Blob): Promise<Blob> {
	if (!file.type.startsWith("image/"))
		throw new Error("Ce fichier n'est pas une image.");
	let bitmap: ImageBitmap;
	try {
		bitmap = await createImageBitmap(file);
	} catch {
		throw new Error("Image illisible. Essaie une capture en PNG ou JPEG.");
	}
	const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(bitmap.width * scale);
	canvas.height = Math.round(bitmap.height * scale);
	const context = canvas.getContext("2d");
	if (!context) throw new Error("Ton navigateur ne peut pas préparer l'image.");
	context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	const webp = await toBlob(canvas, "image/webp", 0.86);
	if (webp?.type === "image/webp") return webp;
	const jpeg = await toBlob(canvas, "image/jpeg", 0.88);
	if (!jpeg) throw new Error("Ton navigateur ne peut pas préparer l'image.");
	return jpeg;
}

/** Envoie une capture déjà compressée et renvoie son identifiant. */
export async function uploadCapture(tradeId: string, image: Blob) {
	const body = new FormData();
	body.set("tradeId", tradeId);
	body.set(
		"file",
		image,
		image.type === "image/webp" ? "capture.webp" : "capture.jpg",
	);
	let res: Response;
	try {
		res = await fetch(`${SERVER}/api/captures`, {
			method: "POST",
			body,
			credentials: "include",
		});
	} catch {
		throw new Error("Envoi impossible : vérifie ta connexion.");
	}
	const data = (await res.json().catch(() => ({}))) as {
		id?: string;
		error?: string;
	};
	if (!res.ok || !data.id) throw new Error(data.error ?? "Envoi impossible.");
	return data.id;
}

/** Images d'un collage (Ctrl+V) ou d'un glisser-déposer. */
export function imagesFrom(data: DataTransfer | null) {
	if (!data) return [];
	return [...data.files].filter((f) => f.type.startsWith("image/"));
}
