import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { FileOpener } from '@capacitor-community/file-opener';
import { Attachment } from './db';

/** Nome file sicuro per il filesystem nativo (rimuove caratteri non ammessi) */
function safeFileName(name: string) {
  return name.replace(/[/\\?%*:|"<>]/g, '_');
}

/**
 * Apre un allegato (link o file) della pianta.
 * Su web usa il trucco anchor/dataURL; su nativo Android scrive il file
 * in cache e lo apre con l'app predefinita (FileOpener), con fallback
 * al menu di condivisione se nessuna app sa gestire il tipo di file.
 */
export async function openAttachment(att: Attachment): Promise<void> {
  if (att.type === 'link') {
    window.open(att.data, '_blank', 'noopener,noreferrer');
    return;
  }

  if (!Capacitor.isNativePlatform()) {
    const a = document.createElement('a');
    a.href = att.data;
    a.download = att.name;
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  const fileName = safeFileName(att.name);
  const base64 = att.data.split(',')[1] ?? att.data;

  try {
    await Filesystem.writeFile({
      path: fileName,
      data: base64,
      directory: Directory.Cache,
    });
    const { uri } = await Filesystem.getUri({ path: fileName, directory: Directory.Cache });
    await FileOpener.open({
      filePath: uri,
      contentType: att.mimeType || 'application/octet-stream',
      openWithDefault: true,
    });
  } catch (err) {
    console.error('[openAttachment] apertura nativa fallita, uso share come fallback', err);
    try {
      const { uri } = await Filesystem.getUri({ path: fileName, directory: Directory.Cache });
      await Share.share({ url: uri });
    } catch (shareErr) {
      console.error('[openAttachment] fallback share fallito', shareErr);
    }
  }
}
