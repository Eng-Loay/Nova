/**
 * ===========================================
 * Universal Media Processor Service
 * ===========================================
 * Handles media processing (images, audio, files) for all channels
 * This ensures consistent behavior across Facebook, WhatsApp, and any future channels
 */

import { logger } from '../config/logger.js';
import { aiService } from './ai.service.js';

// Document processing libraries
let pdfParse = null;
let mammoth = null;

// Lazy load document processing libraries
const loadPdfParse = async () => {
  if (!pdfParse) {
    try {
      pdfParse = (await import('pdf-parse')).default;
    } catch (e) {
      logger.warn('pdf-parse not available:', e.message);
    }
  }
  return pdfParse;
};

const loadMammoth = async () => {
  if (!mammoth) {
    try {
      mammoth = await import('mammoth');
    } catch (e) {
      logger.warn('mammoth not available:', e.message);
    }
  }
  return mammoth;
};

class MediaProcessorService {
  /**
   * Process attachments from any channel
   * @param {Object} options
   * @param {Object} options.company - Company object
   * @param {Array} options.attachments - Array of attachments to process
   * @param {string} options.messageText - Original text message (if any)
   * @param {string} options.channelType - Channel type (FACEBOOK, WHATSAPP, etc.)
   * @param {Function} options.downloadAttachment - Function to download attachment (returns URL or buffer)
   * @returns {Promise<{processedMessage: string, hasMedia: boolean, mediaInfo: Object}>}
   */
  async processAttachments({ company, attachments, messageText = '', channelType, downloadAttachment }) {
    let processedMessage = messageText || '';
    let hasMedia = false;
    const mediaInfo = {
      images: [],
      audio: [],
      files: [],
    };

    if (!attachments || attachments.length === 0) {
      return { processedMessage, hasMedia, mediaInfo };
    }

    logger.info(`Processing ${attachments.length} attachment(s) for channel: ${channelType}`);

    for (const attachment of attachments) {
      try {
        const attachmentType = this.getAttachmentType(attachment, channelType);
        
        logger.info(`Processing attachment type: ${attachmentType}, attachment:`, JSON.stringify(attachment, null, 2));

        if (attachmentType === 'image') {
          const result = await this.processImage({
            company,
            attachment,
            messageText,
            downloadAttachment,
            channelType,
          });
          
          if (result.processedMessage) {
            processedMessage = result.processedMessage;
            hasMedia = true;
            mediaInfo.images.push(result.mediaInfo);
          }
        } else if (attachmentType === 'audio' || attachmentType === 'voice') {
          const result = await this.processAudio({
            company,
            attachment,
            messageText,
            downloadAttachment,
            channelType,
          });
          
          if (result.processedMessage) {
            processedMessage = result.processedMessage;
            hasMedia = true;
            mediaInfo.audio.push(result.mediaInfo);
          }
        } else if (attachmentType === 'file' || attachmentType === 'document') {
          // Handle document file types (PDF, Word, text, etc.)
          const result = await this.processDocument({
            company,
            attachment,
            messageText,
            downloadAttachment,
            channelType,
          });
          
          if (result.processedMessage) {
            processedMessage = result.processedMessage;
            hasMedia = true;
            mediaInfo.files.push(result.mediaInfo);
          } else {
            // Fallback if document processing fails
            logger.info(`Document attachment detected but couldn't be processed`);
            hasMedia = true;
            mediaInfo.files.push({
              type: attachment.type || 'unknown',
              mimetype: attachment.mimetype,
            });
          }
        } else {
          logger.info(`Unsupported attachment type: ${attachmentType}`);
        }
      } catch (mediaError) {
        logger.error(`Error processing attachment:`, {
          error: mediaError.message,
          stack: mediaError.stack,
          attachmentType: attachment.type || 'unknown',
        });
        
        // Continue with text message if media processing fails
        if (!processedMessage) {
          processedMessage = messageText || 'عذراً، لم أتمكن من معالجة الملف المرسل. يرجى المحاولة مرة أخرى.';
        }
      }
    }

    return { processedMessage, hasMedia, mediaInfo };
  }

  /**
   * Get attachment type based on channel and attachment data
   */
  getAttachmentType(attachment, channelType) {
    // Facebook format
    if (attachment.type) {
      const type = attachment.type.toLowerCase();
      // Normalize voice/audio types
      if (type === 'ptt' || type === 'voice') {
        return 'audio';
      }
      return type;
    }

    // WhatsApp format - check type first (PTT messages have type='ptt')
    if (attachment.type) {
      const type = attachment.type.toLowerCase();
      if (type === 'ptt' || type === 'voice') {
        return 'audio';
      }
      if (type === 'image' || type === 'video') {
        return type;
      }
    }

    // Check mimetype
    if (attachment.mimetype) {
      if (attachment.mimetype.startsWith('image/')) {
        return 'image';
      }
      if (attachment.mimetype.startsWith('audio/') || 
          attachment.mimetype.includes('voice') || 
          attachment.mimetype.includes('ogg') || 
          attachment.mimetype.includes('opus')) {
        return 'audio';
      }
      if (attachment.mimetype.startsWith('video/')) {
        return 'video';
      }
      // Document types
      if (attachment.mimetype.includes('pdf') ||
          attachment.mimetype.includes('word') ||
          attachment.mimetype.includes('document') ||
          attachment.mimetype.includes('text/') ||
          attachment.mimetype.includes('spreadsheet') ||
          attachment.mimetype.includes('excel') ||
          attachment.mimetype.includes('json') ||
          attachment.mimetype.includes('xml') ||
          attachment.mimetype.includes('csv')) {
        return 'document';
      }
      return 'file';
    }
    
    // Check filename for document types
    const filename = (attachment.filename || attachment.name || '').toLowerCase();
    if (filename.endsWith('.pdf') || 
        filename.endsWith('.doc') || 
        filename.endsWith('.docx') ||
        filename.endsWith('.txt') ||
        filename.endsWith('.xlsx') ||
        filename.endsWith('.xls') ||
        filename.endsWith('.csv') ||
        filename.endsWith('.json') ||
        filename.endsWith('.xml')) {
      return 'document';
    }

    // Generic format
    if (attachment.hasMedia) {
      // Try to infer from filename
      const filename = attachment.filename || attachment.name || '';
      if (/\.(jpg|jpeg|png|gif|webp)$/i.test(filename)) {
        return 'image';
      }
      if (/\.(mp3|wav|ogg|m4a|webm|opus)$/i.test(filename)) {
        return 'audio';
      }
    }

    return 'file';
  }

  /**
   * Process image attachment
   */
  async processImage({ company, attachment, messageText, downloadAttachment, channelType }) {
    try {
      logger.info(`Processing image attachment for channel: ${channelType}`);

      // Download image
      let imageUrl;
      if (downloadAttachment) {
        imageUrl = await downloadAttachment(attachment);
      } else {
        // Try to get URL directly
        imageUrl = attachment.url || attachment.data || attachment.payload?.url;
      }

      if (!imageUrl) {
        logger.warn(`No image URL found for attachment`);
        return { processedMessage: null, mediaInfo: null };
      }

      // Convert buffer to base64 data URL if needed
      if (Buffer.isBuffer(imageUrl)) {
        const contentType = attachment.mimetype || attachment.message?.mimetype || 'image/jpeg';
        const base64 = imageUrl.toString('base64');
        imageUrl = `data:${contentType};base64,${base64}`;
        logger.info(`Converted image buffer to base64 data URL, size: ${imageUrl.length} chars`);
      }

      // Analyze image with AI
      const userPrompt = messageText || 'ما هذه الصورة؟ صف ما تراه بالتفصيل وأجب على أي أسئلة متعلقة بها.';
      const imageAnalysis = await aiService.analyzeImage(company, imageUrl, userPrompt);

      let processedMessage;
      if (messageText && messageText.trim()) {
        processedMessage = `${messageText}\n\n[الصورة المرسلة تُظهر: ${imageAnalysis}]`;
      } else {
        processedMessage = `العميل أرسل صورة. ${imageAnalysis}`;
      }

      logger.info(`Image processed successfully for company ${company.id}`);

      return {
        processedMessage,
        mediaInfo: {
          type: 'image',
          analysis: imageAnalysis,
          url: imageUrl,
        },
      };
    } catch (error) {
      logger.error(`Error processing image:`, error);
      throw error;
    }
  }

  /**
   * Process audio/voice attachment
   */
  async processAudio({ company, attachment, messageText, downloadAttachment, channelType }) {
    try {
      logger.info(`Processing audio/voice attachment for channel: ${channelType}`);

      // Download audio
      let audioBuffer;
      if (downloadAttachment) {
        const result = await downloadAttachment(attachment);
        audioBuffer = Buffer.isBuffer(result) ? result : Buffer.from(result);
      } else {
        // Try to get buffer directly
        audioBuffer = attachment.data || attachment.buffer;
        if (!audioBuffer) {
          logger.warn(`No audio buffer found for attachment`);
          return { processedMessage: null, mediaInfo: null };
        }
        audioBuffer = Buffer.isBuffer(audioBuffer) ? audioBuffer : Buffer.from(audioBuffer);
      }

      if (!audioBuffer || audioBuffer.length === 0) {
        logger.warn(`Empty audio buffer`);
        return { processedMessage: null, mediaInfo: null };
      }

      // Determine file extension/filename
      const filename = this.getAudioFilename(attachment, channelType);

      // Transcribe audio with AI
      const transcription = await aiService.transcribeAudio(company, audioBuffer, filename);

      const processedMessage = transcription || messageText || 'تم استلام رسالة صوتية لكن لم أتمكن من تحويلها إلى نص.';

      logger.info(`Audio transcribed successfully for company ${company.id}`);

      return {
        processedMessage,
        mediaInfo: {
          type: 'audio',
          transcription,
          filename,
          size: audioBuffer.length,
        },
      };
    } catch (error) {
      logger.error(`Error processing audio:`, error);
      throw error;
    }
  }

  /**
   * Process document attachment (PDF, Word, text files)
   */
  async processDocument({ company, attachment, messageText, downloadAttachment, channelType }) {
    try {
      logger.info(`Processing document attachment for channel: ${channelType}`);

      // Download document
      let documentBuffer;
      if (downloadAttachment) {
        const result = await downloadAttachment(attachment);
        documentBuffer = Buffer.isBuffer(result) ? result : Buffer.from(result);
      } else {
        // Try to get buffer directly
        documentBuffer = attachment.data || attachment.buffer;
        if (!documentBuffer) {
          logger.warn(`No document buffer found for attachment`);
          return { processedMessage: null, mediaInfo: null };
        }
        documentBuffer = Buffer.isBuffer(documentBuffer) ? documentBuffer : Buffer.from(documentBuffer);
      }

      if (!documentBuffer || documentBuffer.length === 0) {
        logger.warn(`Empty document buffer`);
        return { processedMessage: null, mediaInfo: null };
      }

      const filename = attachment.filename || attachment.name || 'document';
      const mimetype = attachment.mimetype || '';
      
      let extractedText = '';
      let documentType = 'unknown';

      // Determine document type and extract text
      if (mimetype.includes('pdf') || filename.toLowerCase().endsWith('.pdf')) {
        documentType = 'pdf';
        extractedText = await this.extractPdfText(documentBuffer);
      } else if (
        mimetype.includes('wordprocessingml') || 
        mimetype.includes('msword') ||
        filename.toLowerCase().endsWith('.docx') ||
        filename.toLowerCase().endsWith('.doc')
      ) {
        documentType = 'word';
        extractedText = await this.extractWordText(documentBuffer);
      } else if (
        mimetype.includes('text/') ||
        mimetype.includes('json') ||
        mimetype.includes('xml') ||
        filename.toLowerCase().endsWith('.txt') ||
        filename.toLowerCase().endsWith('.json') ||
        filename.toLowerCase().endsWith('.xml') ||
        filename.toLowerCase().endsWith('.csv')
      ) {
        documentType = 'text';
        extractedText = documentBuffer.toString('utf-8');
      } else if (
        mimetype.includes('spreadsheet') ||
        mimetype.includes('excel') ||
        filename.toLowerCase().endsWith('.xlsx') ||
        filename.toLowerCase().endsWith('.xls')
      ) {
        documentType = 'excel';
        extractedText = await this.extractExcelText(documentBuffer);
      } else {
        // Try to read as text anyway
        try {
          extractedText = documentBuffer.toString('utf-8');
          // Check if it's valid text (not binary)
          if (extractedText.includes('\x00') || /[\x00-\x08\x0E-\x1F]/.test(extractedText.slice(0, 100))) {
            logger.info(`Document appears to be binary, cannot extract text`);
            return { processedMessage: null, mediaInfo: null };
          }
          documentType = 'text';
        } catch {
          logger.info(`Could not extract text from document`);
          return { processedMessage: null, mediaInfo: null };
        }
      }

      if (!extractedText || extractedText.trim().length === 0) {
        logger.info(`No text extracted from document`);
        return { 
          processedMessage: messageText || 'تم استلام ملف لكن لم أتمكن من قراءة محتواه. يرجى إرسال محتوى الملف كنص.', 
          mediaInfo: { type: documentType, filename, size: documentBuffer.length } 
        };
      }

      // Truncate very long documents
      const maxLength = 8000;
      const truncated = extractedText.length > maxLength;
      if (truncated) {
        extractedText = extractedText.substring(0, maxLength) + '\n\n[... تم اقتطاع باقي المحتوى بسبب الطول ...]';
      }

      logger.info(`Document text extracted successfully: ${extractedText.length} characters, type: ${documentType}`);

      // Build processed message with document content
      let processedMessage;
      if (messageText && messageText.trim()) {
        processedMessage = `${messageText}\n\n[📄 محتوى الملف "${filename}":\n${extractedText}]`;
      } else {
        processedMessage = `العميل أرسل ملف "${filename}".\n\n📄 محتوى الملف:\n${extractedText}`;
      }

      return {
        processedMessage,
        mediaInfo: {
          type: documentType,
          filename,
          size: documentBuffer.length,
          textLength: extractedText.length,
          truncated,
        },
      };
    } catch (error) {
      logger.error(`Error processing document:`, error);
      return { 
        processedMessage: messageText || 'تم استلام ملف لكن حدث خطأ أثناء قراءته.', 
        mediaInfo: { type: 'error', error: error.message } 
      };
    }
  }

  /**
   * Extract text from PDF
   */
  async extractPdfText(buffer) {
    try {
      const pdfParser = await loadPdfParse();
      if (!pdfParser) {
        logger.warn('PDF parser not available');
        return '';
      }
      const data = await pdfParser(buffer);
      return data.text || '';
    } catch (error) {
      logger.error('Error extracting PDF text:', error);
      return '';
    }
  }

  /**
   * Extract text from Word document
   */
  async extractWordText(buffer) {
    try {
      const mammothLib = await loadMammoth();
      if (!mammothLib) {
        logger.warn('Mammoth (Word parser) not available');
        return '';
      }
      const result = await mammothLib.extractRawText({ buffer });
      return result.value || '';
    } catch (error) {
      logger.error('Error extracting Word text:', error);
      return '';
    }
  }

  /**
   * Extract text from Excel file
   */
  async extractExcelText(buffer) {
    try {
      // xlsx is already installed
      const XLSX = await import('xlsx');
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      
      let text = '';
      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const csv = XLSX.utils.sheet_to_csv(sheet);
        text += `[ورقة: ${sheetName}]\n${csv}\n\n`;
      }
      
      return text.trim();
    } catch (error) {
      logger.error('Error extracting Excel text:', error);
      return '';
    }
  }

  /**
   * Get audio filename based on attachment and channel
   */
  getAudioFilename(attachment, channelType) {
    // Check if filename is provided
    if (attachment.filename || attachment.name) {
      return attachment.filename || attachment.name;
    }

    // Check mimetype
    if (attachment.mimetype) {
      if (attachment.mimetype.includes('mp3')) return 'audio.mp3';
      if (attachment.mimetype.includes('wav')) return 'audio.wav';
      if (attachment.mimetype.includes('ogg')) return 'audio.ogg';
      if (attachment.mimetype.includes('webm')) return 'audio.webm';
      if (attachment.mimetype.includes('opus')) return 'audio.opus';
      if (attachment.mimetype.includes('m4a')) return 'audio.m4a';
    }

    // Check URL
    if (attachment.url) {
      const url = attachment.url.toLowerCase();
      if (url.includes('.mp3')) return 'audio.mp3';
      if (url.includes('.wav')) return 'audio.wav';
      if (url.includes('.ogg')) return 'audio.ogg';
      if (url.includes('.webm')) return 'audio.webm';
      if (url.includes('.opus')) return 'audio.opus';
      if (url.includes('.m4a')) return 'audio.m4a';
    }

    // Default based on channel
    if (channelType === 'WHATSAPP') {
      return 'audio.ogg'; // WhatsApp typically uses OGG Opus
    }

    return 'audio.webm'; // Default for Facebook/others
  }

  /**
   * Extract attachments from message based on channel type
   * @param {Object} message - Raw message object from channel
   * @param {string} channelType - Channel type
   * @returns {Array} Array of attachment objects
   */
  extractAttachments(message, channelType) {
    switch (channelType) {
      case 'FACEBOOK':
        return message.message?.attachments || message.attachments || [];
      
      case 'WHATSAPP':
        // WhatsApp format from whatsapp-web.js
        const attachments = [];
        
        // Check for voice messages (PTT - Push to Talk) - these might not always have hasMedia flag
        const isVoiceMessage = message.type === 'ptt' || 
                              (message.type === 'audio' && !message.hasMedia);
        
        // Check for document messages
        const isDocumentMessage = message.type === 'document' || message.type === 'application';
        
        // Process if hasMedia flag is true OR if it's a voice/document message
        if (message.hasMedia || isVoiceMessage || isDocumentMessage) {
          // Map WhatsApp message types to our standard format
          let attachmentType = message.type || 'file';
          
          // Normalize type names - PTT messages are voice/audio
          if (attachmentType === 'ptt' || attachmentType === 'audio' || attachmentType === 'voice') {
            attachmentType = 'audio';
            logger.info(`WhatsApp voice message detected: type=${message.type}, normalized to audio`);
          } else if (attachmentType === 'image') {
            attachmentType = 'image';
          } else if (attachmentType === 'video') {
            attachmentType = 'video';
          } else if (attachmentType === 'document' || attachmentType === 'application') {
            attachmentType = 'document';
            logger.info(`WhatsApp document detected: type=${message.type}, mimetype=${message.mimetype}`);
          }
          
          attachments.push({
            type: attachmentType,
            mimetype: message.mimetype || (isVoiceMessage ? 'audio/ogg; codecs=opus' : null),
            filename: message.filename || message._data?.filename,
            data: message.data, // Buffer if available
            mediaKey: message.mediaKey,
            url: message._data?.url, // URL if available
            message: message, // Keep reference to original message for downloadMedia()
            isVoiceMessage: isVoiceMessage, // Flag for voice messages
            isDocumentMessage: isDocumentMessage, // Flag for document messages
          });
        }
        
        if (attachments.length > 0) {
          logger.info(`WhatsApp extracted ${attachments.length} attachment(s): ${attachments.map(a => a.type).join(', ')}`);
        }
        
        return attachments;
      
      default:
        // Generic format
        return message.attachments || message.media || [];
    }
  }
}

export const mediaProcessorService = new MediaProcessorService();

