// Demo Files Manager for Wiki Concierge - Fixed timing issues
class DemoFilesManager {
    constructor() {
        this.demoFiles = {
            'demo-it-support': {
                name: 'DemoInc_IT_Support_Contact_Info.txt',
                path: '/demo-files/DemoInc_IT_Support_Contact_Info.txt',
                type: 'txt'
            },
            'demo-benefits': {
                name: 'DemoInc_Benefits_Overview.md',
                path: '/demo-files/DemoInc_Benefits_Overview.md',
                type: 'md'
            },
            'demo-holiday': {
                name: 'DemoInc_Holiday_Schedule_2026.pdf',
                path: '/demo-files/DemoInc_Holiday_Schedule_2026.pdf',
                type: 'pdf'
            },
            'demo-onboarding': {
                name: 'DemoInc_Onboarding_Checklist.docx',
                path: '/demo-files/DemoInc_Onboarding_Checklist.docx',
                type: 'docx'
            }
        };
        
        this.loadedDemoFiles = new Set();
        // Don't initialize immediately - wait for WikiConcierge
    }
    
    async init() {
        // Wait for WikiConcierge to be fully initialized
        await this.waitForWikiConcierge();
        
        // Add loading indicator to demo section
        const demoSection = document.querySelector('.demo-section');
        if (demoSection) {
            const loadingDiv = document.createElement('div');
            loadingDiv.id = 'demo-loading';
            loadingDiv.innerHTML = `
                <div style="text-align: center; padding: 1rem; color: var(--muted-text); font-size: 0.875rem;">
                    <div style="display: inline-block; margin-right: 0.5rem;">
                        <div class="bounce-dot" style="animation-delay: 0s;"></div>
                        <div class="bounce-dot" style="animation-delay: 0.1s;"></div>
                        <div class="bounce-dot" style="animation-delay: 0.2s;"></div>
                    </div>
                    Loading demo files...
                </div>
            `;
            demoSection.appendChild(loadingDiv);
        }
        
        await this.loadDemoFilesToIndexedDB();
        this.setupEventListeners();
        
        // Remove loading indicator
        const loadingDiv = document.getElementById('demo-loading');
        if (loadingDiv) {
            loadingDiv.remove();
        }
    }
    
    async waitForWikiConcierge() {
        // Wait for WikiConcierge to initialize with exponential backoff
        let attempts = 0;
        const maxAttempts = 20;
        
        while (attempts < maxAttempts) {
            if (window.wikiConcierge && window.wikiConcierge.db) {
                console.log('WikiConcierge IndexedDB ready');
                return;
            }
            
            const delay = Math.min(100 * Math.pow(1.5, attempts), 2000);
            await new Promise(resolve => setTimeout(resolve, delay));
            attempts++;
        }
        
        console.error('WikiConcierge failed to initialize within timeout');
        throw new Error('WikiConcierge initialization timeout');
    }
    
    async loadDemoFilesToIndexedDB() {
        console.log('Loading demo files to IndexedDB...');
        
        for (const [demoId, fileInfo] of Object.entries(this.demoFiles)) {
            try {
                // Check if demo file is already loaded
                const existingFile = await this.getFileFromIndexedDB(demoId);
                if (existingFile) {
                    console.log(`Demo file ${fileInfo.name} already loaded`);
                    this.loadedDemoFiles.add(demoId);
                    continue;
                }
                
                // Show loading state
                const demoElement = document.querySelector(`[data-id="${demoId}"]`);
                if (demoElement) {
                    demoElement.style.opacity = '0.6';
                    demoElement.style.cursor = 'wait';
                }
                
                // Load demo file content
                const content = await this.fetchDemoFileContent(fileInfo.path, fileInfo.type);
                if (content) {
                    await this.saveFileToIndexedDB(demoId, fileInfo.name, content);
                    this.loadedDemoFiles.add(demoId);
                    console.log(`Demo file ${fileInfo.name} loaded successfully`);
                    
                    // Restore normal state
                    if (demoElement) {
                        demoElement.style.opacity = '1';
                        demoElement.style.cursor = 'pointer';
                    }
                }
            } catch (error) {
                console.error(`Failed to load demo file ${fileInfo.name}:`, error);
                // Restore normal state even on error
                const demoElement = document.querySelector(`[data-id="${demoId}"]`);
                if (demoElement) {
                    demoElement.style.opacity = '1';
                    demoElement.style.cursor = 'pointer';
                }
            }
        }
    }
    
    async fetchDemoFileContent(filePath, fileType) {
        try {
            const response = await fetch(filePath);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            
            let content;
            if (fileType === 'txt' || fileType === 'md') {
                content = await response.text();
            } else {
                // For PDF and DOCX, use embedded content
                const actualContent = {
                    'pdf': `Demo-Inc. Official Company Holiday Schedule 2026
This document outlines the official paid company holidays for all full-time Demo-Inc. employees in the calendar year 2026. We believe in providing our team with time to rest, recharge, and spend time with loved ones.

Observed Holidays (Offices Closed)
• New Year's Day: Friday, January 1
• Martin Luther King Jr. Day: Monday, January 18
• Memorial Day: Monday, May 31
• Independence Day: Monday, July 5 (Observed)
• Labor Day: Monday, September 7
• Columbus Day: Monday, October 12
• Veterans Day: Wednesday, November 11
• Thanksgiving Day: Thursday, November 26
• Christmas Day: Friday, December 25

Additional Information:
- All holidays are paid time off
- If a holiday falls on a weekend, the following Monday will be observed
- Employees working on holidays receive double pay
- Holiday schedule is subject to change with 30 days notice

For questions about holiday policies, contact HR at hr@demo-inc.com`,
                    'docx': `New Employee Onboarding Checklist - DemoInc

Welcome to DemoInc! This checklist will guide you through your first few weeks.

Week 1 - Getting Started:
□ Complete all HR paperwork and forms
□ Set up company email account and systems access
□ Attend new employee orientation session
□ Meet with your direct manager
□ Receive company laptop and equipment
□ Set up workspace and phone extension

Week 2 - Training and Integration:
□ Complete required compliance training modules
□ Attend department overview meeting
□ Review company policies and procedures
□ Schedule one-on-one with team members
□ Set up calendar and meeting preferences
□ Complete IT security training

Week 3 - Project Assignment and Goals:
□ Receive first project assignments
□ Attend regular team meetings
□ Review performance expectations with manager
□ Set up weekly one-on-one meeting schedule
□ Complete any remaining training requirements
□ Submit feedback on onboarding process

Additional Resources:
- Employee handbook available on company intranet
- HR contact: hr@demo-inc.com
- IT support: support@demo-inc.com
- Manager: [Your manager's name and contact]`
                };
                
                content = actualContent[fileType] || `[Demo File: ${filePath}]\n\nThis is a demo file that would contain company documentation.\n\nFile type: ${fileType.toUpperCase()}`;
            }
            
            return content;
        } catch (error) {
            console.error(`Error fetching demo file ${filePath}:`, error);
            // Return realistic placeholder content based on file type
            const placeholders = {
                'txt': `DemoInc IT Support Contact Information

IT Support Team Contact Details:
- Email: itsupport@demoinc.com
- Phone: (555) 123-4567
- Hours: Monday-Friday 8AM-6PM EST
- Emergency: (555) 999-8888 (24/7)

Common Issues:
1. Password Reset
2. Software Installation
3. Network Connectivity
4. Hardware Problems

Please include your employee ID when contacting support.`,
                'md': `# DemoInc Benefits Overview

## Health Insurance
- Medical: Blue Cross Blue Shield
- Dental: Delta Dental
- Vision: VSP

## Retirement
- 401(k) with 6% company match
- Roth IRA options available

## Time Off
- 20 PTO days per year
- 10 paid holidays
- Sick leave: 5 days

## Additional Benefits
- Gym membership reimbursement
- Professional development budget
- Flexible work arrangements`,
                'pdf': `Demo-Inc. Official Company Holiday Schedule 2026
This document outlines the official paid company holidays for all full-time Demo-Inc. employees in the calendar year 2026. We believe in providing our team with time to rest, recharge, and spend time with loved ones.

Observed Holidays (Offices Closed)
• New Year's Day: Friday, January 1
• Martin Luther King Jr. Day: Monday, January 18
• Memorial Day: Monday, May 31
• Independence Day: Monday, July 5 (Observed)
• Labor Day: Monday, September 7
• Columbus Day: Monday, October 12
• Veterans Day: Wednesday, November 11
• Thanksgiving Day: Thursday, November 26
• Christmas Day: Friday, December 25

Additional Information:
- All holidays are paid time off
- If a holiday falls on a weekend, the following Monday will be observed
- Employees working on holidays receive double pay
- Holiday schedule is subject to change with 30 days notice

For questions about holiday policies, contact HR at hr@demo-inc.com`,
                'docx': `New Employee Onboarding Checklist - DemoInc

Welcome to DemoInc! This checklist will guide you through your first few weeks.

Week 1 - Getting Started:
□ Complete all HR paperwork and forms
□ Set up company email account and systems access
□ Attend new employee orientation session
□ Meet with your direct manager
□ Receive company laptop and equipment
□ Set up workspace and phone extension

Week 2 - Training and Integration:
□ Complete required compliance training modules
□ Attend department overview meeting
□ Review company policies and procedures
□ Schedule one-on-one with team members
□ Set up calendar and meeting preferences
□ Complete IT security training

Week 3 - Project Assignment and Goals:
□ Receive first project assignments
□ Attend regular team meetings
□ Review performance expectations with manager
□ Set up weekly one-on-one meeting schedule
□ Complete any remaining training requirements
□ Submit feedback on onboarding process

Additional Resources:
- Employee handbook available on company intranet
- HR contact: hr@demo-inc.com
- IT support: support@demo-inc.com
- Manager: [Your manager's name and contact]`
            };
            
            return placeholders[fileType] || `[Demo File: ${filePath}]\n\nThis is a demo file that would contain company documentation.\n\nFile type: ${fileType.toUpperCase()}`;
        }
    }
    
    setupEventListeners() {
        const demoFiles = document.querySelectorAll('.demo-file');
        demoFiles.forEach(file => {
            file.addEventListener('click', (e) => this.handleDemoFileClick(e));
        });
    }
    
    async handleDemoFileClick(e) {
        const demoFile = e.currentTarget;
        const demoId = demoFile.dataset.id;
        const fileName = demoFile.dataset.name;
        
        if (!this.loadedDemoFiles.has(demoId)) {
            console.log(`Demo file ${fileName} not yet loaded, loading now...`);
            try {
                const fileInfo = this.demoFiles[demoId];
                const content = await this.fetchDemoFileContent(fileInfo.path, fileInfo.type);
                if (content) {
                    await this.saveFileToIndexedDB(demoId, fileName, content);
                    this.loadedDemoFiles.add(demoId);
                }
            } catch (error) {
                console.error(`Failed to load demo file ${fileName}:`, error);
                return;
            }
        }
        
        // Toggle selection
        if (demoFile.classList.contains('selected')) {
            demoFile.classList.remove('selected');
            this.removeDemoFileFromSelection(demoId);
        } else {
            demoFile.classList.add('selected');
            this.addDemoFileToSelection(demoId, fileName);
        }
    }
    
    addDemoFileToSelection(demoId, fileName) {
        if (window.wikiConcierge) {
            const newFile = {
                id: demoId,
                name: fileName,
                type: 'demo',
                size: null
            };
            
            const existingIndex = window.wikiConcierge.selectedFiles.findIndex(f => f.id === demoId);
            if (existingIndex === -1) {
                window.wikiConcierge.selectedFiles.push(newFile);
                window.wikiConcierge.updateUI();
            }
        }
    }
    
    removeDemoFileFromSelection(demoId) {
        if (window.wikiConcierge) {
            window.wikiConcierge.selectedFiles = window.wikiConcierge.selectedFiles.filter(f => f.id !== demoId);
            window.wikiConcierge.updateUI();
        }
    }
    
    async saveFileToIndexedDB(fileId, fileName, content) {
        return new Promise((resolve, reject) => {
            if (!window.wikiConcierge || !window.wikiConcierge.db) {
                reject(new Error('IndexedDB not available'));
                return;
            }
            
            try {
                const transaction = window.wikiConcierge.db.transaction(['documents'], 'readwrite');
                const objectStore = transaction.objectStore('documents');
                
                const fileData = {
                    id: fileId,
                    name: fileName,
                    content: content,
                    timestamp: Date.now()
                };
                
                const request = objectStore.put(fileData);
                
                request.onsuccess = () => {
                    console.log(`Demo file ${fileName} saved to IndexedDB`);
                    resolve();
                };
                
                request.onerror = () => {
                    console.error('Error saving demo file to IndexedDB:', request.error);
                    reject(request.error);
                };
            } catch (error) {
                console.error('Transaction error:', error);
                reject(error);
            }
        });
    }
    
    async getFileFromIndexedDB(fileId) {
        return new Promise((resolve, reject) => {
            if (!window.wikiConcierge || !window.wikiConcierge.db) {
                reject(new Error('IndexedDB not available'));
                return;
            }
            
            try {
                const transaction = window.wikiConcierge.db.transaction(['documents'], 'readonly');
                const objectStore = transaction.objectStore('documents');
                const request = objectStore.get(fileId);
                
                request.onsuccess = () => {
                    resolve(request.result);
                };
                
                request.onerror = () => {
                    reject(request.error);
                };
            } catch (error) {
                console.error('Transaction error:', error);
                reject(error);
            }
        });
    }
}

// Initialize demo files manager when DOM is loaded
let demoFilesManager;

document.addEventListener('DOMContentLoaded', () => {
    // Wait longer for WikiConcierge to fully initialize
    setTimeout(async () => {
        try {
            demoFilesManager = new DemoFilesManager();
            await demoFilesManager.init();
        } catch (error) {
            console.error('Failed to initialize demo files:', error);
        }
    }, 500); // Increased delay to ensure WikiConcierge is ready
});