const { executeQuery, Connectiontype } = require('./DBAccessLibrary'); // Adjust path as needed
const sql = require('mssql');

const insertAuditRecord = async (auditRecord) => {
  try {
    const query = `
      INSERT INTO itracks.dbo.WMS_trnWKHIssueFlowAudit (
        journalcode, IssueName, ftpfilename, createdon, duname, xmlContent, isretriggered,
        Downloadpath, statusid, status, remarks, issuccess, isactive, updatedon, empno, submissionstatus, Issuecode
      )
      VALUES (
        @journalcode, @IssueName, @ftpfilename, GETDATE(), @duname, @xmlContent, @isretriggered,
        @Downloadpath, @statusid, @status, @remarks, @issuccess, @isactive, GETDATE(), @empno, @submissionstatus, @Issuecode
      )
    `;

    const params = [
      { name: 'journalcode', type: sql.NVarChar, value: auditRecord.journalcode},
      { name: 'IssueName', type: sql.NVarChar, value: auditRecord.issueName},
      { name: 'ftpfilename', type: sql.NVarChar, value: auditRecord.ftpfilename},
      { name: 'createdon', type: sql.DateTime, value: auditRecord.createdon},
      { name: 'duname', type: sql.NVarChar, value: auditRecord.duname},
      { name: 'xmlContent', type: sql.NVarChar, value: auditRecord.xmlContent},
      { name: 'isretriggered', type: sql.NVarChar, value: auditRecord.isretriggered},
      { name: 'Downloadpath', type: sql.NVarChar, value: auditRecord.downloadpath},
      { name: 'statusid', type: sql.NVarChar, value: auditRecord.statusid},
      { name: 'status', type: sql.NVarChar, value: auditRecord.status},
      { name: 'remarks', type: sql.NVarChar, value: auditRecord.remarks},
      { name: 'issuccess', type: sql.NVarChar, value: auditRecord.issuccess},
      { name: 'isactive', type: sql.NVarChar, value: auditRecord.isactive},
      { name: 'updatedon', type: sql.DateTime, value: auditRecord.updatedon},
      //{ name: 'stageName', type: sql.NVarChar, value: auditRecord.stageName},
      { name: 'empno', type: sql.NVarChar, value: auditRecord.empno},
      { name: 'submissionstatus', type: sql.NVarChar, value: auditRecord.submissionstatus},
      { name: 'Issuecode', type: sql.NVarChar, value: auditRecord.Issuecode}
    ];
    // console.log(executeQuery);
    // console.log(Connectiontype);
    const eConnectionType = Connectiontype.iTracks;
    const result = await executeQuery(query, params, eConnectionType);
    console.log('WKH Audit record inserted successfully');
    return result;
  } catch (error) {
    console.error('Error inserting WKH audit record:', error);
    throw error;
  }
};

const insertCupAuditRecord = async (auditRecord) => {
  try {
    const query = `
      INSERT INTO itracks.dbo.WMS_trnCUPIssueFlowAudit (
        journalcode, IssueName, ftpfilename, createdon, duname, xmlContent, isretriggered,
        Downloadpath, statusid, status, remarks, issuccess, isactive, updatedon, empno, submissionstatus, Issuecode
      )
      VALUES (
        @journalcode, @IssueName, @ftpfilename, GETDATE(), @duname, @xmlContent, @isretriggered,
        @Downloadpath, @statusid, @status, @remarks, @issuccess, @isactive, GETDATE(), @empno, @submissionstatus, @Issuecode
      )
    `;

    const params = [
      { name: 'journalcode', type: sql.NVarChar, value: auditRecord.journalcode},
      { name: 'IssueName', type: sql.NVarChar, value: auditRecord.issueName},
      { name: 'ftpfilename', type: sql.NVarChar, value: auditRecord.ftpfilename},
      { name: 'createdon', type: sql.DateTime, value: auditRecord.createdon},
      { name: 'duname', type: sql.NVarChar, value: auditRecord.duname},
      { name: 'xmlContent', type: sql.NVarChar, value: auditRecord.xmlContent},
      { name: 'isretriggered', type: sql.NVarChar, value: auditRecord.isretriggered},
      { name: 'Downloadpath', type: sql.NVarChar, value: auditRecord.downloadpath},
      { name: 'statusid', type: sql.NVarChar, value: auditRecord.statusid},
      { name: 'status', type: sql.NVarChar, value: auditRecord.status},
      { name: 'remarks', type: sql.NVarChar, value: auditRecord.remarks},
      { name: 'issuccess', type: sql.NVarChar, value: auditRecord.issuccess},
      { name: 'isactive', type: sql.NVarChar, value: auditRecord.isactive},
      { name: 'updatedon', type: sql.DateTime, value: auditRecord.updatedon},
      //{ name: 'stageName', type: sql.NVarChar, value: auditRecord.stageName},
      { name: 'empno', type: sql.NVarChar, value: auditRecord.empno},
      { name: 'submissionstatus', type: sql.NVarChar, value: auditRecord.submissionstatus},
      { name: 'Issuecode', type: sql.NVarChar, value: auditRecord.Issuecode}
    ];
    // console.log(executeQuery);
    // console.log(Connectiontype);
    const eConnectionType = Connectiontype.iTracks;
    const result = await executeQuery(query, params, eConnectionType);
    console.log('CUP Audit record inserted successfully');
    return result;
  } catch (error) {
    console.error('Error inserting Cup audit record:', error);
    throw error;
  }
};

module.exports = { insertAuditRecord,insertCupAuditRecord };
