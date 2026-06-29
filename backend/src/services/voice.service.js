/**
 * ===========================================
 * Voice Service - Voice Cloning & TTS
 * ===========================================
 * Handles voice cloning, TTS generation, and voice management
 */

import OpenAI from 'openai';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// OpenAI TTS voices (Arabic-friendly)
const TTS_VOICES = {
  'alloy': 'alloy',
  'echo': 'echo',
  'fable': 'fable',
  'onyx': 'onyx',
  'nova': 'nova',
  'shimmer': 'shimmer',
};

class VoiceService {
  constructor() {
    this.clients = new Map();
    this.uploadsDir = path.join(__dirname, '../../uploads/voices');
    this.ensureUploadsDir();
  }

  /**
   * Ensure uploads directory exists
   */
  async ensureUploadsDir() {
    try {
      await fs.mkdir(this.uploadsDir, { recursive: true });
    } catch (error) {
      logger.error('Error creating uploads directory:', error);
    }
  }

  /**
   * Get or create OpenAI client for a company
   * Uses company's API key if available, otherwise falls back to environment variable
   */
  getClient(company) {
    // Check company's API key first (if provided and not empty)
    let apiKey = company.openaiApiKey;
    
    // If company doesn't have an API key or it's empty/null, use environment variable
    if (!apiKey || (typeof apiKey === 'string' && apiKey.trim() === '')) {
      apiKey = process.env.OPENAI_API_KEY;
    }
    
    // Trim whitespace if it's a string
    if (typeof apiKey === 'string') {
      apiKey = apiKey.trim();
    }
    
    if (!apiKey || apiKey === '') {
      throw new Error('OpenAI API key not configured');
    }

    const cacheKey = `${company.id}:${apiKey.substring(0, 10)}`;
    
    if (!this.clients.has(cacheKey)) {
      this.clients.set(cacheKey, new OpenAI({ apiKey }));
    }

    return this.clients.get(cacheKey);
  }

  /**
   * Upload and process voice sample
   * For now, we store the voice sample and use OpenAI TTS with voice selection
   * When OpenAI releases voice cloning API, we can integrate it here
   */
  async uploadVoiceSample(companyId, audioBuffer, filename, mimeType) {
    try {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
      });

      if (!company) {
        throw new Error('Company not found');
      }

      // Save voice sample file
      const fileExtension = filename.split('.').pop() || 'mp3';
      const voiceFileName = `voice_${companyId}_${Date.now()}.${fileExtension}`;
      const voiceFilePath = path.join(this.uploadsDir, voiceFileName);

      await fs.writeFile(voiceFilePath, audioBuffer);

      // Get relative URL for storage
      const voiceSampleUrl = `/uploads/voices/${voiceFileName}`;

      // Create or update voice clone record
      const existingVoice = await prisma.voiceClone.findFirst({
        where: { companyId },
      });

      let voiceClone;
      if (existingVoice) {
        // Delete old file if exists
        if (existingVoice.voiceSampleUrl) {
          try {
            const oldFilePath = path.join(
              __dirname,
              '../../',
              existingVoice.voiceSampleUrl.replace(/^\//, '')
            );
            await fs.unlink(oldFilePath);
          } catch (error) {
            logger.warn('Could not delete old voice file:', error);
          }
        }

        voiceClone = await prisma.voiceClone.update({
          where: { id: existingVoice.id },
          data: {
            voiceSampleUrl,
            updatedAt: new Date(),
          },
        });
      } else {
        voiceClone = await prisma.voiceClone.create({
          data: {
            companyId,
            voiceSampleUrl,
            name: `Voice Clone ${new Date().toLocaleDateString()}`,
          },
        });
      }

      logger.info(`Voice sample uploaded for company ${companyId}: ${voiceFileName}`);

      return voiceClone;
    } catch (error) {
      logger.error('Error uploading voice sample:', error);
      throw error;
    }
  }

  /**
   * Generate audio from text using TTS
   * Uses OpenAI TTS API with voice selection
   */
  async generateSpeech(companyId, text, voiceModelId = null) {
    try {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        include: {
          voiceClones: {
            where: { isActive: true },
            take: 1,
          },
        },
      });

      if (!company) {
        throw new Error('Company not found');
      }

      const client = this.getClient(company);
      
      // If no text provided, return error
      if (!text || !text.trim()) {
        throw new Error('Text is required for speech generation');
      }

      // Determine which voice to use
      // For Arabic, use 'nova' which is the best OpenAI voice for Arabic text
      // It sounds natural and realistic for Arabic pronunciation
      let voiceToUse = 'nova'; // Default to 'nova' - best for Arabic
      
      if (voiceModelId) {
        // If specific voice model ID provided, use it
        voiceToUse = voiceModelId;
      } else if (company.voiceClones.length > 0 && company.voiceClones[0].voiceModelId) {
        // Use cloned voice if available (for future use)
        voiceToUse = company.voiceClones[0].voiceModelId;
      } else {
        // Always default to 'nova' for Arabic - it's the most realistic for Arabic
        // Other good options for Arabic:
        // - 'shimmer' (female voice, good for Arabic)
        // - 'onyx' (male voice, deep, good for Arabic)
        // - 'nova' (best overall for Arabic - recommended)
        voiceToUse = 'nova'; // Best for Arabic - realistic and natural
      }
      
      logger.info(`Using voice: ${voiceToUse} for company ${companyId} (Arabic support: excellent)`);

      // Generate speech using OpenAI TTS
      // Use tts-1-hd for better quality, especially for Arabic
      const response = await client.audio.speech.create({
        model: 'tts-1-hd', // Higher quality for better Arabic pronunciation
        voice: voiceToUse,
        input: text,
        response_format: 'mp3',
      });

      // Convert response to buffer
      const audioBuffer = Buffer.from(await response.arrayBuffer());

      // Save audio file
      const audioFileName = `tts_${companyId}_${Date.now()}.mp3`;
      const audioFilePath = path.join(this.uploadsDir, audioFileName);
      await fs.writeFile(audioFilePath, audioBuffer);

      const audioUrl = `/uploads/voices/${audioFileName}`;

      logger.info(`Speech generated for company ${companyId}, length: ${text.length} chars`);

      return {
        audioBuffer,
        audioUrl,
        duration: this.estimateDuration(text),
      };
    } catch (error) {
      logger.error('Error generating speech:', error);
      throw new Error(`فشل في توليد الصوت: ${error.message}`);
    }
  }

  /**
   * Estimate audio duration based on text length
   * Average speaking rate: ~150 words per minute
   */
  estimateDuration(text) {
    const words = text.split(/\s+/).length;
    const minutes = words / 150;
    return Math.ceil(minutes * 60); // Return in seconds
  }

  /**
   * Preview voice clone by generating sample audio
   */
  async previewVoice(companyId) {
    try {
      const sampleText = 'مرحبًا، تم استنساخ الصوت بنجاح.';
      const result = await this.generateSpeech(companyId, sampleText);
      return result;
    } catch (error) {
      logger.error('Error previewing voice:', error);
      throw error;
    }
  }

  /**
   * Activate voice clone for company
   */
  async activateVoiceClone(companyId, voiceCloneId) {
    try {
      // Deactivate all other voice clones for this company
      await prisma.voiceClone.updateMany({
        where: { companyId },
        data: { isActive: false },
      });

      // Activate the selected voice clone
      const voiceClone = await prisma.voiceClone.update({
        where: { id: voiceCloneId, companyId },
        data: { isActive: true },
      });

      // Update company to use this voice clone
      await prisma.company.update({
        where: { id: companyId },
        data: { 
          activeVoiceCloneId: voiceCloneId,
          voiceEnabled: true,
        },
      });

      logger.info(`Voice clone ${voiceCloneId} activated for company ${companyId}`);
      return voiceClone;
    } catch (error) {
      logger.error('Error activating voice clone:', error);
      throw error;
    }
  }

  /**
   * Deactivate voice clone for company
   */
  async deactivateVoiceClone(companyId) {
    try {
      await prisma.voiceClone.updateMany({
        where: { companyId },
        data: { isActive: false },
      });

      await prisma.company.update({
        where: { id: companyId },
        data: { 
          activeVoiceCloneId: null,
          voiceEnabled: false,
        },
      });

      logger.info(`Voice clone deactivated for company ${companyId}`);
      return true;
    } catch (error) {
      logger.error('Error deactivating voice clone:', error);
      throw error;
    }
  }

  /**
   * Get voice clone for company
   */
  async getVoiceClone(companyId) {
    try {
      const voiceClone = await prisma.voiceClone.findFirst({
        where: { 
          companyId,
          isActive: true,
        },
      });

      return voiceClone;
    } catch (error) {
      logger.error('Error getting voice clone:', error);
      return null;
    }
  }

  /**
   * Delete voice clone
   */
  async deleteVoiceClone(companyId, voiceCloneId) {
    try {
      const voiceClone = await prisma.voiceClone.findUnique({
        where: { id: voiceCloneId, companyId },
      });

      if (!voiceClone) {
        throw new Error('Voice clone not found');
      }

      // Delete voice sample file
      if (voiceClone.voiceSampleUrl) {
        try {
          const filePath = path.join(
            __dirname,
            '../../',
            voiceClone.voiceSampleUrl.replace(/^\//, '')
          );
          await fs.unlink(filePath);
        } catch (error) {
          logger.warn('Could not delete voice file:', error);
        }
      }

      // Delete voice clone record
      await prisma.voiceClone.delete({
        where: { id: voiceCloneId },
      });

      logger.info(`Voice clone ${voiceCloneId} deleted for company ${companyId}`);
      return true;
    } catch (error) {
      logger.error('Error deleting voice clone:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const voiceService = new VoiceService();

