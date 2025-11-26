require('dotenv').config();
const path = require('path');
const fs = require('fs');
const xml2jsonConvertor = require('xml2js');
const config = require('./config.json');
const repo = require('./repository/index.js');
const { insertAuditRecord , insertCupAuditRecord } = require('./dbUtils');
var dbexec = require('./DBAccessLibrary.js');
const { DateTime } = require('mssql');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = 0;
const { customer } = process.env;
const main = async () => {
    return new Promise(async resolve => {
        try {
            const customers = {
                "Wolters-Kluwer-Health": config["Wolters-Kluwer-Health"],
            };

            for (const customerName in customers) {
                const customerConfig = customers[customerName];
                const { tmpPath, ftpInfo } = customerConfig;

                const FilesFromFTP = await repo.getFilesFromFTP(ftpInfo);
                for (let index = 0; index < FilesFromFTP.length; index++) {
                    const Files = FilesFromFTP[index];
                    const WorkOrderCreationInput = {};
                    let journalname, modFtpPackageName, xmlContent, tmpFolder, itemCode;

                    try {
                        modFtpPackageName = path.parse(Files.name).name.toLocaleUpperCase();
                        const nameSplit = path.parse(modFtpPackageName).name.split('_');
                        journalname = nameSplit[0];
                        const volumename = nameSplit[1];
                        let issuename = nameSplit[2];
                        const xmlitemCode = `${journalname}_${volumename}_${issuename}.xml`;
                        console.log(xmlitemCode)
                          //Add leading zero if issuename is a single digit
                        if (issuename.length === 1) {
                            issuename = `0${issuename}`;
                        }
                        //Format issuename with parentheses
                        issuename = `(${issuename})`;
                        itemCode = `${journalname}_${volumename}${issuename}`;
                        console.log(itemCode);
                        tmpFolder = path.join(tmpPath, journalname);
                        console.log(tmpFolder);
                        repo.checkDirectorySync(path.join(tmpFolder, modFtpPackageName));
                        await repo.downloadFileFromSFTP(
                            Files.ftpPath + Files.name,
                            path.join(tmpFolder, Files.name),
                            ftpInfo,
                        );

                        if (customerName === "Wolters-Kluwer-Health") {
                            const exePath = config.Wkh_XmlCreation.path;
                            const xmlFilePath = path.join(tmpFolder, Files.name);
                            console.log(xmlFilePath)
                            if (!xmlFilePath) {
                                console.error('Invalid file path. Please check your config and file details.');
                            }
                            console.log('Exe running Started...');
                            const response = await repo.execute(exePath, [xmlFilePath]);
                            console.log('Exe running Completed...');
                            const files = await fs.promises.readdir(tmpFolder);
                            const targetFile = files.find(file => file === xmlitemCode);
                            //const findXmlFile = files.find(file => path.extname(file) === '.xml');
                            const xmlFile = path.join(tmpFolder, targetFile);
                            console.log(xmlFile);
                            try {
                                await fs.promises.access(xmlFile);
                                console.log('XML file exists.');
                            } catch (error) {
                                console.error('Failed to access XML file or read its content.', error);
                            }
                            xmlContent = await repo.readXmlContent(xmlFile);
                            console.log('Journal Name:', journalname);

                            if (!response) {
                                throw new Error("Excel to Xml Execution Failed");
                            }
                        } else if (customerName === "CUP-Journals") {
                            const xmlResult = await repo.xltoxml(path.join(tmpFolder, Files.name));
                            console.log(xmlResult);
                            if (xmlResult.is_success === false) {
                                throw new Error(xmlResult.message);
                            }
                            //xmlContent = await repo.readXmlContent(xmlResult.content);
                            xmlContent = xmlResult.content;
                        }

                        Object.assign(WorkOrderCreationInput, {
                            journalcode: journalname,
                            issueName: modFtpPackageName,
                            ftpfilename: Files.name,
                            createdon: new Date(),
                            duname: customerConfig.duname,
                            xmlContent: xmlContent,
                            isretriggered: 'N',
                            downloadpath: tmpFolder,
                            statusid: '1',
                            status: '',
                            remarks: '',
                            issuccess: '',
                            isactive: '',
                            updatedon: new Date(),
                            empno: '',
                            submissionstatus: '',
                            Issuecode: itemCode
                        });
                        if (customerName === "Wolters-Kluwer-Health") {
                            await insertAuditRecord(WorkOrderCreationInput);
                        } else if (customerName === "CUP-Journals") {
                            await insertCupAuditRecord(WorkOrderCreationInput);
                        }
                        await repo.moveFilesToSuccessOrFailure(ftpInfo, Files.name, true);

                    } catch (err) {
                        console.error('Error processing file:', Files.name);
                        console.error(err);
                        Object.assign(WorkOrderCreationInput, {
                            journalcode: journalname || '', 
                            issueName: modFtpPackageName || '',
                            ftpfilename: Files.name,
                            createdon: new Date(),
                            duname: customerConfig.duname,
                            xmlContent: xmlContent || '',
                            isretriggered: 'N',
                            downloadpath: tmpFolder || '',
                            statusid: '0',
                            status: '',
                            remarks: err.message,
                            issuccess: 'N',
                            isactive: 'N',
                            updatedon: new Date(),
                            empno: '',
                            submissionstatus: '',
                            Issuecode: itemCode || ''
                        });
                        if (customerName === "Wolters-Kluwer-Health") {
                            await insertAuditRecord(WorkOrderCreationInput);
                        } else if (customerName === "CUP-Journals") {
                            await insertCupAuditRecord(WorkOrderCreationInput);
                        }
                        await repo.moveFilesToSuccessOrFailure(ftpInfo, Files.name, false);
                    }
                }
            }
        } catch (err) {
            console.error('Error in main process:', err); 
              // Dynamically handle the error based on the customer
              const customerName = err.customerName || "Wolters-Kluwer-Health"; // Default to Wolters-Kluwer-Health if customerName is not available
              await repo.moveFilesToSuccessOrFailure(config[customerName].ftpInfo, null, false);
        }
        resolve();
    });
};
const CUPmain = async () => {
    return new Promise(async resolve => {
        try {
            const customers = {
                "CUP-Journals": config["CUP-Journals"]
            };

            for (const customerName in customers) {
                const customerConfig = customers[customerName];
                const { tmpPath, ftpInfo } = customerConfig;

                const FilesFromFTP = await repo.getFilesFromFTP(ftpInfo);
                for (let index = 0; index < FilesFromFTP.length; index++) {
                    const Files = FilesFromFTP[index];
                    const WorkOrderCreationInput = {};
                    let journalname, modFtpPackageName, xmlContent, tmpFolder, itemCode;

                    try {
                        modFtpPackageName = path.parse(Files.name).name.toLocaleUpperCase();
                        const nameSplit = path.parse(modFtpPackageName).name.split('_');
                        journalname = nameSplit[0];
                        const volumename = nameSplit[1];
                        let issuename = nameSplit[2];
                        const xmlitemCode = `${journalname}_${volumename}_${issuename}.xml`;
                        console.log(xmlitemCode);
                        //Add leading zero if issuename is a single digit
                        if (issuename.length === 1) {
                            issuename = `0${issuename}`;
                        }
                        //Format issuename with parentheses
                        issuename = `(${issuename})`;
                        itemCode = `${journalname}_${volumename}${issuename}`;
                        console.log(itemCode);
                        tmpFolder = path.join(tmpPath, journalname);

                        repo.checkDirectorySync(path.join(tmpFolder, modFtpPackageName));
                        await repo.downloadFileFromSFTP(
                            Files.ftpPath + Files.name,
                            path.join(tmpFolder, Files.name),
                            ftpInfo,
                        );

                        if (customerName === "Wolters-Kluwer-Health") {
                            const exePath = config.Wkh_XmlCreation.path;
                            const xmlFilePath = path.join(tmpFolder, Files.name);
                            if (!xmlFilePath) {
                                console.error('Invalid file path. Please check your config and file details.');
                            }
                            console.log('Exe running Started...');
                            const response = await repo.execute(exePath, [xmlFilePath]);
                            console.log('Exe running Completed...');
                            const files = await fs.promises.readdir(tmpFolder);
                            const targetFile = files.find(file => file === xmlitemCode);
                            //const findXmlFile = files.find(file => path.extname(file) === '.xml');
                            if (!targetFile) {
                                console.error('XML file not found.');
                            }
                            const xmlFile = path.join(tmpFolder, targetFile);
                            console.log(xmlFile);
                            try {
                                await fs.promises.access(xmlFile);
                                console.log('XML file exists.');
                            } catch (error) {
                                console.error('Failed to access XML file or read its content.', error);
                            }
                            xmlContent = await repo.readXmlContent(xmlFile);
                            console.log('Journal Name:', journalname);

                            if (!response) {
                                throw new Error("Excel to Xml Execution Failed");
                            }
                        } else if (customerName === "CUP-Journals") {
                            //EXE-EXECUTION:
                            const exePath = config.Cup_XmlCreation.path;
                            const xmlFilePath = path.join(tmpFolder, Files.name);
                            if (!xmlFilePath) {
                                console.error('Invalid file path. Please check your config and file details.');
                            }
                            console.log('Exe running Started...');
                            const response = await repo.execute(exePath, [xmlFilePath]);
                            console.log('Exe running Completed...');
                            const files = await fs.promises.readdir(tmpFolder);
                            const targetFile = files.find(file => file === xmlitemCode);
                            //const findXmlFile = files.find(file => path.extname(file) === '.xml');
                            if (!targetFile) {
                                console.error('XML file not found.');
                            }
                            const xmlFile = path.join(tmpFolder, targetFile);
                            console.log(xmlFile);
                            try {
                                await fs.promises.access(xmlFile);
                                console.log('XML file exists.');
                            } catch (error) {
                                console.error('Failed to access XML file or read its content.', error);
                            }
                            xmlContent = await repo.readXmlContent(xmlFile);
                            console.log('Journal Name:', journalname);

                            if (!response) {
                                throw new Error("Excel to Xml Execution Failed");
                            }
                            const serverPath = `\\\\integrafs2\\Cupjournals\\13_WMS\\${journalname}\\01_Issueproof\\01_Activity`;
                            console.log(serverPath);
                            if (!fs.existsSync(serverPath)) {
                                fs.mkdirSync(serverPath, { recursive: true });
                                console.log(`Created folder: ${serverPath}`);
                            } else {
                                console.log(`Folder already exists: ${serverPath}`);
                            }

                            if (!Array.isArray(files) || files.length === 0) {
                                console.log("No files available to filter.");
                            } else {
                                const xmlAndXlsxFiles = files.filter(file => {
                                    if (typeof file !== "string") return false; 
                                    const ext = path.extname(file).toLowerCase(); 
                                    return ext === ".xml" || ext === ".xlsx";
                                });
                            
                                console.log(`Filtered Files Count: ${xmlAndXlsxFiles.length}`); 
                            
                                if (xmlAndXlsxFiles.length > 0) {
                                    for (let i = 0; i < xmlAndXlsxFiles.length; i++) {
                                        const file = xmlAndXlsxFiles[i];
                                        const xmlandxlnameSplit = path.parse(file).name.split('_');
                                        const xmlandxljournalname = xmlandxlnameSplit[0];
                                        const xmlandxlvolumename = xmlandxlnameSplit[1];
                                        let xmlandxlissuename = xmlandxlnameSplit[2];
                                        //Add leading zero if xmlandxlissuename is a single digit
                                        if (xmlandxlissuename.length === 1) {
                                            xmlandxlissuename = `0${xmlandxlissuename}`;
                                        }
                                        const xmlandxlitemCode = `${xmlandxljournalname}_${xmlandxlvolumename}_${xmlandxlissuename}${path.extname(file)}`;
                                        console.log(xmlandxlitemCode);
                                        const sourcePath = path.join(tmpFolder, file);
                                        const destinationPath = path.join(serverPath, xmlandxlitemCode);

                                        try {
                                            fs.copyFileSync(sourcePath, destinationPath);
                                            console.log(`Copied: ${file} to ${destinationPath}`);
                                        } catch (err) {
                                            console.error(`Error copying file ${file}:`, err);
                                        }
                                    }
                                } else {
                                    console.log("No XML or XLSX files found.");
                                }
                            }
                        }

                        Object.assign(WorkOrderCreationInput, {
                            journalcode: journalname,
                            issueName: modFtpPackageName,
                            ftpfilename: Files.name,
                            createdon: new Date(),
                            duname: customerConfig.duname,
                            xmlContent: xmlContent,
                            isretriggered: 'N',
                            downloadpath: tmpFolder,
                            statusid: '1',
                            status: '',
                            remarks: '',
                            issuccess: '',
                            isactive: '',
                            updatedon: new Date(),
                            empno: '',
                            submissionstatus: '',
                            Issuecode: itemCode
                        });
                        if (customerName === "Wolters-Kluwer-Health") {
                            await insertAuditRecord(WorkOrderCreationInput);
                        } else if (customerName === "CUP-Journals") {
                            await insertCupAuditRecord(WorkOrderCreationInput);
                        }
                        await repo.moveFilesToSuccessOrFailure(ftpInfo, Files.name, true);

                    } catch (err) {
                        console.error('Error processing file:', Files.name);
                        console.error(err);
                        Object.assign(WorkOrderCreationInput, {
                            journalcode: journalname || '', 
                            issueName: modFtpPackageName || '',
                            ftpfilename: Files.name,
                            createdon: new Date(),
                            duname: customerConfig.duname,
                            xmlContent: xmlContent || '',
                            isretriggered: 'N',
                            downloadpath: tmpFolder || '',
                            statusid: '0',
                            status: '',
                            //remarks: err.message,
                            remarks: err.message,
                            issuccess: 'N',
                            isactive: 'N',
                            updatedon: new Date(),
                            empno: '',
                            submissionstatus: '',
                            Issuecode: itemCode || ''
                        });
                        if (customerName === "Wolters-Kluwer-Health") {
                            await insertAuditRecord(WorkOrderCreationInput);
                        } else if (customerName === "CUP-Journals") {
                            await insertCupAuditRecord(WorkOrderCreationInput);
                        }
                        await repo.moveFilesToSuccessOrFailure(ftpInfo, Files.name, false);
                    }
                }
            }
        } catch (err) {
            console.error('Error in main process:', err); 
              // Dynamically handle the error based on the customer
              const customerName = err.customerName || "Wolters-Kluwer-Health"; 
              await repo.moveFilesToSuccessOrFailure(config[customerName].ftpInfo, null, false);
        }
        resolve();
    });
};

(async () => {
    await main();
    //await CUPmain()
    process.exit();
})();