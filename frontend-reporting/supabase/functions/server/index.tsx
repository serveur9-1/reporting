import { Hono } from 'npm:hono';
import { cors } from 'npm:hono/cors';
import { logger } from 'npm:hono/logger';
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as kv from './kv_store.tsx';

const app = new Hono();

// Middleware
app.use('*', cors());
app.use('*', logger(console.log));

// Supabase client
const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
);

// Auth helper
async function getUser(request: Request) {
  const accessToken = request.headers.get('Authorization')?.split(' ')[1];
  if (!accessToken) {
    return { user: null, error: 'No token provided' };
  }
  const { data: { user }, error } = await supabase.auth.getUser(accessToken);
  return { user, error };
}

// ====== AUTH ROUTES ======

app.post('/make-server-81b20bb6/auth/signup', async (c) => {
  try {
    const { email, password, name, role = 'user' } = await c.req.json();

    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      user_metadata: { name, role },
      email_confirm: true // Auto-confirm since email server not configured
    });

    if (error) {
      console.log(`Signup error for ${email}: ${error.message}`);
      return c.json({ error: error.message }, 400);
    }

    // Store user profile in KV
    await kv.set(`user:${data.user.id}`, {
      id: data.user.id,
      email: data.user.email,
      name,
      role,
      createdAt: new Date().toISOString()
    });

    return c.json({ user: data.user });
  } catch (error: any) {
    console.log(`Signup error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.post('/make-server-81b20bb6/auth/signin', async (c) => {
  try {
    const { email, password } = await c.req.json();

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      console.log(`Sign in error for ${email}: ${error.message}`);
      return c.json({ error: error.message }, 400);
    }

    // Get user profile
    const profile = await kv.get(`user:${data.user.id}`);

    return c.json({ 
      session: data.session,
      user: data.user,
      profile 
    });
  } catch (error: any) {
    console.log(`Sign in error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

// ====== DATA IMPORT ROUTES ======

app.post('/make-server-81b20bb6/imports', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const body = await c.req.json();
    const { fileName, fileType, data, metadata } = body;

    const importId = `import:${Date.now()}:${user.id}`;

    // Check for duplicates
    const existingImports = await kv.getByPrefix('import:');
    const duplicates = [];

    for (const existingImport of existingImports) {
      if (existingImport.fileName === fileName && existingImport.fileType === fileType) {
        // Check data similarity
        const similarity = checkDataSimilarity(data, existingImport.data);
        if (similarity > 0.9) {
          duplicates.push(existingImport);
        }
      }
    }

    if (duplicates.length > 0) {
      return c.json({ 
        error: 'Duplicate data detected',
        duplicates: duplicates.map(d => d.id),
        duplicateCount: duplicates.length
      }, 409);
    }

    const importRecord = {
      id: importId,
      fileName,
      fileType,
      data,
      metadata,
      userId: user.id,
      importedAt: new Date().toISOString(),
      rowCount: data.length
    };

    await kv.set(importId, importRecord);

    return c.json({ 
      success: true,
      import: importRecord,
      message: `${data.length} rows imported successfully`
    });
  } catch (error: any) {
    console.log(`Import error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.get('/make-server-81b20bb6/imports', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const imports = await kv.getByPrefix('import:');
    const userImports = imports.filter((imp: any) => imp.userId === user.id);

    return c.json({ imports: userImports });
  } catch (error: any) {
    console.log(`Get imports error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.delete('/make-server-81b20bb6/imports/:id', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const importId = c.req.param('id');
    
    // Vérifier que l'import appartient à l'utilisateur
    const importRecord = await kv.get(importId);
    if (!importRecord) {
      return c.json({ error: 'Import not found' }, 404);
    }

    if (importRecord.userId !== user.id) {
      return c.json({ error: 'Unauthorized to delete this import' }, 403);
    }

    await kv.del(importId);

    return c.json({ success: true, message: 'Import deleted successfully' });
  } catch (error: any) {
    console.log(`Delete import error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

// ====== REPORT ROUTES ======

app.post('/make-server-81b20bb6/reports', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const body = await c.req.json();
    const { reportType, dateRange, dataSourceIds, calculations } = body;

    const reportId = `report:${Date.now()}:${user.id}`;

    // Fetch data sources
    const dataSources = await kv.mget(dataSourceIds);

    // Perform calculations
    const calculatedData = performCalculations(dataSources, calculations);

    const report = {
      id: reportId,
      reportType,
      dateRange,
      dataSourceIds,
      calculations,
      result: calculatedData,
      userId: user.id,
      createdAt: new Date().toISOString(),
      status: 'draft'
    };

    await kv.set(reportId, report);

    return c.json({ success: true, report });
  } catch (error: any) {
    console.log(`Create report error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.get('/make-server-81b20bb6/reports', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const reports = await kv.getByPrefix('report:');
    const userReports = reports.filter((rep: any) => rep.userId === user.id);

    return c.json({ reports: userReports });
  } catch (error: any) {
    console.log(`Get reports error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

// ====== VALIDATION WORKFLOW ROUTES ======

app.post('/make-server-81b20bb6/validations', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const body = await c.req.json();
    const { reportId, workflowId } = body;

    const validationId = `validation:${Date.now()}:${reportId}`;

    // Get workflow configuration
    const workflow = await kv.get(workflowId);
    if (!workflow) {
      return c.json({ error: 'Workflow not found' }, 404);
    }

    const validation = {
      id: validationId,
      reportId,
      workflowId,
      currentStep: 0,
      steps: workflow.steps,
      status: 'pending',
      submittedBy: user.id,
      submittedAt: new Date().toISOString(),
      history: []
    };

    await kv.set(validationId, validation);

    // Update report status
    const report = await kv.get(reportId);
    if (report) {
      report.status = 'in_validation';
      report.validationId = validationId;
      await kv.set(reportId, report);
    }

    return c.json({ success: true, validation });
  } catch (error: any) {
    console.log(`Create validation error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.post('/make-server-81b20bb6/validations/:id/approve', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const validationId = c.req.param('id');
    const { comment, signature } = await c.req.json();

    const validation = await kv.get(validationId);
    if (!validation) {
      return c.json({ error: 'Validation not found' }, 404);
    }

    // Check if user is the validator for current step
    const currentStep = validation.steps[validation.currentStep];
    const userProfile = await kv.get(`user:${user.id}`);

    if (currentStep.validatorRole !== userProfile.role) {
      return c.json({ error: 'Unauthorized validator' }, 403);
    }

    // Add to history
    validation.history.push({
      step: validation.currentStep,
      action: 'approved',
      validatorId: user.id,
      validatorName: userProfile.name,
      comment,
      signature,
      timestamp: new Date().toISOString()
    });

    // Move to next step or complete
    validation.currentStep++;
    if (validation.currentStep >= validation.steps.length) {
      validation.status = 'approved';
      
      // Update report status
      const report = await kv.get(validation.reportId);
      if (report) {
        report.status = 'approved';
        await kv.set(validation.reportId, report);
      }
    }

    await kv.set(validationId, validation);

    return c.json({ success: true, validation });
  } catch (error: any) {
    console.log(`Approve validation error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.post('/make-server-81b20bb6/validations/:id/reject', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const validationId = c.req.param('id');
    const { comment } = await c.req.json();

    const validation = await kv.get(validationId);
    if (!validation) {
      return c.json({ error: 'Validation not found' }, 404);
    }

    const userProfile = await kv.get(`user:${user.id}`);

    validation.history.push({
      step: validation.currentStep,
      action: 'rejected',
      validatorId: user.id,
      validatorName: userProfile.name,
      comment,
      timestamp: new Date().toISOString()
    });

    validation.status = 'rejected';

    // Update report status
    const report = await kv.get(validation.reportId);
    if (report) {
      report.status = 'rejected';
      await kv.set(validation.reportId, report);
    }

    await kv.set(validationId, validation);

    return c.json({ success: true, validation });
  } catch (error: any) {
    console.log(`Reject validation error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.get('/make-server-81b20bb6/validations/pending', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const userProfile = await kv.get(`user:${user.id}`);
    const validations = await kv.getByPrefix('validation:');

    const pendingValidations = validations.filter((val: any) => {
      if (val.status !== 'pending') return false;
      const currentStep = val.steps[val.currentStep];
      return currentStep && currentStep.validatorRole === userProfile.role;
    });

    return c.json({ validations: pendingValidations });
  } catch (error: any) {
    console.log(`Get pending validations error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

// ====== CONFIGURATION ROUTES ======

app.post('/make-server-81b20bb6/config/file-types', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const config = await c.req.json();
    const configId = `fileconfig:${config.name}`;

    await kv.set(configId, {
      ...config,
      createdBy: user.id,
      createdAt: new Date().toISOString()
    });

    return c.json({ success: true, config });
  } catch (error: any) {
    console.log(`Create file config error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.get('/make-server-81b20bb6/config/file-types', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const configs = await kv.getByPrefix('fileconfig:');
    return c.json({ configs });
  } catch (error: any) {
    console.log(`Get file configs error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.delete('/make-server-81b20bb6/config/file-types/:name', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const name = c.req.param('name');
    await kv.del(`fileconfig:${name}`);

    return c.json({ success: true });
  } catch (error: any) {
    console.log(`Delete file config error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.post('/make-server-81b20bb6/config/workflows', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const workflow = await c.req.json();
    const workflowId = `workflow:${workflow.name}`;

    await kv.set(workflowId, {
      ...workflow,
      createdBy: user.id,
      createdAt: new Date().toISOString()
    });

    return c.json({ success: true, workflow });
  } catch (error: any) {
    console.log(`Create workflow error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.get('/make-server-81b20bb6/config/workflows', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const workflows = await kv.getByPrefix('workflow:');
    return c.json({ workflows });
  } catch (error: any) {
    console.log(`Get workflows error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.delete('/make-server-81b20bb6/config/workflows/:id', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const id = c.req.param('id');
    await kv.del(id);

    return c.json({ success: true });
  } catch (error: any) {
    console.log(`Delete workflow error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

// ====== USERS ROUTES ======

app.get('/make-server-81b20bb6/users', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const users = await kv.getByPrefix('user:');
    return c.json({ users });
  } catch (error: any) {
    console.log(`Get users error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

// ====== GROUPS ROUTES ======

app.post('/make-server-81b20bb6/config/groups', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const group = await c.req.json();
    const groupId = `group:${group.id || group.name}`;

    await kv.set(groupId, {
      ...group,
      createdBy: user.id,
      createdAt: new Date().toISOString()
    });

    return c.json({ success: true, group });
  } catch (error: any) {
    console.log(`Create group error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.get('/make-server-81b20bb6/config/groups', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const groups = await kv.getByPrefix('group:');
    return c.json({ groups });
  } catch (error: any) {
    console.log(`Get groups error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.delete('/make-server-81b20bb6/config/groups/:id', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const id = c.req.param('id');
    await kv.del(`group:${id}`);

    return c.json({ success: true });
  } catch (error: any) {
    console.log(`Delete group error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

// ====== ROLES ROUTES ======

app.post('/make-server-81b20bb6/config/roles', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const role = await c.req.json();
    const roleId = `role:${role.id || role.name}`;

    await kv.set(roleId, {
      ...role,
      createdBy: user.id,
      createdAt: new Date().toISOString()
    });

    return c.json({ success: true, role });
  } catch (error: any) {
    console.log(`Create role error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.get('/make-server-81b20bb6/config/roles', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const roles = await kv.getByPrefix('role:');
    return c.json({ roles });
  } catch (error: any) {
    console.log(`Get roles error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.delete('/make-server-81b20bb6/config/roles/:id', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const id = c.req.param('id');
    await kv.del(`role:${id}`);

    return c.json({ success: true });
  } catch (error: any) {
    console.log(`Delete role error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

// ====== CALCULATIONS ROUTES ======

app.post('/make-server-81b20bb6/config/calculations', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const calculation = await c.req.json();
    const calcId = `calculation:${calculation.name}`;

    await kv.set(calcId, {
      ...calculation,
      createdBy: user.id,
      createdAt: new Date().toISOString()
    });

    return c.json({ success: true, calculation });
  } catch (error: any) {
    console.log(`Create calculation error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.get('/make-server-81b20bb6/config/calculations', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const calculations = await kv.getByPrefix('calculation:');
    return c.json({ calculations });
  } catch (error: any) {
    console.log(`Get calculations error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.delete('/make-server-81b20bb6/config/calculations/:name', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const name = c.req.param('name');
    await kv.del(`calculation:${name}`);

    return c.json({ success: true });
  } catch (error: any) {
    console.log(`Delete calculation error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

// ====== TEMPLATES ROUTES ======

app.post('/make-server-81b20bb6/config/templates', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const template = await c.req.json();
    const templateId = `template:${template.name}`;

    await kv.set(templateId, {
      ...template,
      createdBy: user.id,
      createdAt: new Date().toISOString()
    });

    return c.json({ success: true, template });
  } catch (error: any) {
    console.log(`Create template error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.get('/make-server-81b20bb6/config/templates', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const templates = await kv.getByPrefix('template:');
    return c.json({ templates });
  } catch (error: any) {
    console.log(`Get templates error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.delete('/make-server-81b20bb6/config/templates/:name', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const name = c.req.param('name');
    await kv.del(`template:${name}`);

    return c.json({ success: true });
  } catch (error: any) {
    console.log(`Delete template error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

// ====== API CONFIGURATION ROUTES ======

app.post('/make-server-81b20bb6/config/apis', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const api = await c.req.json();
    const apiId = `apiconfig:${api.name}`;

    await kv.set(apiId, {
      ...api,
      createdBy: user.id,
      createdAt: new Date().toISOString()
    });

    return c.json({ success: true, api });
  } catch (error: any) {
    console.log(`Create API config error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.get('/make-server-81b20bb6/config/apis', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const apis = await kv.getByPrefix('apiconfig:');
    return c.json({ apis });
  } catch (error: any) {
    console.log(`Get API configs error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.delete('/make-server-81b20bb6/config/apis/:name', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const name = c.req.param('name');
    await kv.del(`apiconfig:${name}`);

    return c.json({ success: true });
  } catch (error: any) {
    console.log(`Delete API config error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

// ====== SIGNATURE ROUTES ======

app.post('/make-server-81b20bb6/signatures', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const { signatureData } = await c.req.json();

    await kv.set(`signature:${user.id}`, {
      userId: user.id,
      signatureData,
      updatedAt: new Date().toISOString()
    });

    return c.json({ success: true });
  } catch (error: any) {
    console.log(`Save signature error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

app.get('/make-server-81b20bb6/signatures/:userId', async (c) => {
  try {
    const { user, error } = await getUser(c.req.raw);
    if (!user) {
      return c.json({ error: error || 'Unauthorized' }, 401);
    }

    const userId = c.req.param('userId');
    const signature = await kv.get(`signature:${userId}`);

    return c.json({ signature });
  } catch (error: any) {
    console.log(`Get signature error: ${error.message}`);
    return c.json({ error: error.message }, 500);
  }
});

// Helper functions

function checkDataSimilarity(data1: any[], data2: any[]): number {
  if (!data1 || !data2 || data1.length === 0 || data2.length === 0) {
    return 0;
  }

  const set1 = new Set(data1.map(row => JSON.stringify(row)));
  const set2 = new Set(data2.map(row => JSON.stringify(row)));

  let matchCount = 0;
  for (const item of set1) {
    if (set2.has(item)) {
      matchCount++;
    }
  }

  return matchCount / Math.max(set1.size, set2.size);
}

function performCalculations(dataSources: any[], calculations: any[]): any {
  const result: any = {};

  for (const calc of calculations) {
    const { name, operation, field, filter } = calc;

    // Flatten all data
    let allData: any[] = [];
    for (const source of dataSources) {
      if (source && source.data) {
        allData = allData.concat(source.data);
      }
    }

    // Apply filter if provided
    if (filter) {
      allData = allData.filter((row: any) => {
        return evaluateFilter(row, filter);
      });
    }

    // Perform operation
    switch (operation) {
      case 'sum':
        result[name] = allData.reduce((sum, row) => sum + (parseFloat(row[field]) || 0), 0);
        break;
      case 'count':
        result[name] = allData.length;
        break;
      case 'avg':
        const total = allData.reduce((sum, row) => sum + (parseFloat(row[field]) || 0), 0);
        result[name] = allData.length > 0 ? total / allData.length : 0;
        break;
      case 'min':
        result[name] = Math.min(...allData.map(row => parseFloat(row[field]) || 0));
        break;
      case 'max':
        result[name] = Math.max(...allData.map(row => parseFloat(row[field]) || 0));
        break;
      default:
        result[name] = null;
    }
  }

  return result;
}

function evaluateFilter(row: any, filter: any): boolean {
  const { field, operator, value } = filter;
  const rowValue = row[field];

  switch (operator) {
    case '==':
      return rowValue == value;
    case '!=':
      return rowValue != value;
    case '>':
      return parseFloat(rowValue) > parseFloat(value);
    case '<':
      return parseFloat(rowValue) < parseFloat(value);
    case '>=':
      return parseFloat(rowValue) >= parseFloat(value);
    case '<=':
      return parseFloat(rowValue) <= parseFloat(value);
    case 'contains':
      return String(rowValue).includes(String(value));
    default:
      return true;
  }
}

Deno.serve(app.fetch);