export interface ExportResult {
  success: boolean;
  url?: string;
  error?: string;
}

/**
 * Creates a new Google Doc with the specified title and puts the markdown content in it.
 */
export async function createGoogleDoc(title: string, content: string, accessToken: string): Promise<ExportResult> {
  try {
    // 1. Create the document metadata
    const createRes = await fetch('https://docs.googleapis.com/v1/documents', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title }),
    });

    if (!createRes.ok) {
      const errText = await createRes.text();
      throw new Error(`Google Docs creation failed: ${errText}`);
    }

    const docData = await createRes.json();
    const documentId = docData.documentId;

    if (!documentId) {
      throw new Error('No documentId returned from Google Docs');
    }

    // 2. Put the text (plain content for compatibility) in the document using batchUpdate
    const updateRes = await fetch(`https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: { index: 1 },
              text: content,
            },
          },
        ],
      }),
    });

    if (!updateRes.ok) {
      const errText = await updateRes.text();
      throw new Error(`Google Docs batchUpdate failed: ${errText}`);
    }

    return {
      success: true,
      url: `https://docs.google.com/document/d/${documentId}/edit`,
    };
  } catch (error: any) {
    console.error('Error creating Google Doc:', error);
    return {
      success: false,
      error: error.message || String(error),
    };
  }
}

/**
 * Creates a file in Google Drive containing the proposal content.
 */
export async function createDriveFile(fileName: string, content: string, accessToken: string): Promise<ExportResult> {
  try {
    // 1. Create the file metadata in Drive
    const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: fileName.endsWith('.md') ? fileName : `${fileName}.md`,
        mimeType: 'text/markdown',
      }),
    });

    if (!createRes.ok) {
      const errText = await createRes.text();
      throw new Error(`Google Drive file metadata creation failed: ${errText}`);
    }

    const fileData = await createRes.json();
    const fileId = fileData.id;

    if (!fileId) {
      throw new Error('No fileId returned from Google Drive');
    }

    // 2. Upload file contents using media upload type
    const uploadRes = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'text/markdown',
      },
      body: content,
    });

    if (!uploadRes.ok) {
      const errText = await uploadRes.text();
      throw new Error(`Google Drive content upload failed: ${errText}`);
    }

    return {
      success: true,
      url: `https://drive.google.com/file/d/${fileId}/view`,
    };
  } catch (error: any) {
    console.error('Error creating Google Drive file:', error);
    return {
      success: false,
      error: error.message || String(error),
    };
  }
}
