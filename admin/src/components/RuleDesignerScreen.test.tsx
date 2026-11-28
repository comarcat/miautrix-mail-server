import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AdminApiClient } from '../api/client';
import { MailFlowRuleItem } from '../types';
import { MailFlowScreen } from './MailFlowScreen';
import { RuleDesignerScreen } from './RuleDesignerScreen';

vi.mock('@xyflow/react', async () => {
  const React = await import('react');
  return { ReactFlow: ({ children }: { children?: ReactNode }) => React.createElement('div', null, children), Controls: () => null, Background: () => null, BackgroundVariant: { Dots: 'dots' } };
});

const rule: MailFlowRuleItem = { id:'r1',name:'Example rule',description:'',schema_version:1,direction:'inbound',scope:{type:'tenant'},match_mode:'all',priority:1,is_enabled:false,stop_after_match:false,pending_review:true,conditions:[{field:'subject',operator:'contains',value:'offer',negate:false}],actions:[{type:'quarantine'}],created_at:'2026-01-01T00:00:00Z',updated_at:'2026-01-01T00:00:00Z',fire_count:4 };
const result = { disposition:'quarantine' as const,reject:null,rules:[{rule_id:'r1',rule_name:'Example rule',matched:true,skipped_reason:null,conditions:[{index:0,field:'subject',operator:'contains',expected:'offer',actual:'special offer',result:true}],actions:[{type:'quarantine'}]}],final_actions:[{type:'quarantine'}] };
describe('mail flow rule designer',()=>{
 let client:AdminApiClient;
 beforeEach(()=>{client=new AdminApiClient('http://test');vi.restoreAllMocks();vi.spyOn(client,'getQueue').mockResolvedValue({data:[]});vi.spyOn(client,'getDomains').mockResolvedValue({data:[]});});
 it('builds and saves a rule, then the saved rule appears after list reload',async()=>{
   const create=vi.spyOn(client,'createRule').mockResolvedValue({data:rule});vi.spyOn(client,'getRules').mockResolvedValue({data:[rule]});
   render(<RuleDesignerScreen client={client}/>);fireEvent.change(screen.getByLabelText('Rule name'),{target:{value:'Example rule'}});fireEvent.change(screen.getByLabelText('Condition value'),{target:{value:'offers.example'}});fireEvent.click(screen.getByText('Save rule'));
   await waitFor(()=>expect(create).toHaveBeenCalledWith(expect.objectContaining({name:'Example rule',conditions:[expect.objectContaining({field:'sender_domain',value:'offers.example'})]})));
   const {unmount}=render(<MailFlowScreen client={client}/>);await waitFor(()=>expect(screen.getByText('Example rule')).toBeInTheDocument());unmount();
 });
 it('reorders the rule list and shows pending review badge',async()=>{
   const second={...rule,id:'r2',name:'Second rule',pending_review:false};vi.spyOn(client,'getRules').mockResolvedValue({data:[rule,second]});const reorder=vi.spyOn(client,'reorderRules').mockResolvedValue({data:[second,rule]});
   render(<MailFlowScreen client={client}/>);await waitFor(()=>expect(screen.getByText('Review before enabling')).toBeInTheDocument());fireEvent.click(screen.getByLabelText('Move Example rule down'));await waitFor(()=>expect(reorder).toHaveBeenCalledWith(['r2','r1']));
 });
 it('renders server simulation trace',async()=>{
   vi.spyOn(client,'simulateRule').mockResolvedValue({data:result});render(<RuleDesignerScreen client={client} rule={rule}/>);fireEvent.click(screen.getByText('Simulate'));await waitFor(()=>expect(screen.getByTestId('simulation-result')).toHaveTextContent('special offer'));
 });
 it('warns before saving a broad reject',async()=>{
   const confirm=vi.spyOn(window,'confirm').mockReturnValue(false);const create=vi.spyOn(client,'createRule');render(<RuleDesignerScreen client={client}/>);fireEvent.change(screen.getByLabelText('Rule name'),{target:{value:'Broad reject'}});fireEvent.change(screen.getByLabelText('Condition field 1'),{target:{value:'subject'}});fireEvent.change(screen.getByLabelText('Condition value'),{target:{value:'*'}});fireEvent.change(screen.getByLabelText('Action 1'),{target:{value:'reject'}});await act(async()=>{fireEvent.click(screen.getByText('Save rule'));await Promise.resolve();});expect(confirm).toHaveBeenCalled();expect(create).not.toHaveBeenCalled();
 });
 it('maps server validation errors to the matching field',async()=>{
   vi.spyOn(client,'updateRule').mockRejectedValue(new Error('API error (400): {"errors":[{"path":"conditions[0].operator","message":"Operator not allowed"}]}'));
   render(<RuleDesignerScreen client={client} rule={rule}/>);fireEvent.click(screen.getByText('Save rule'));await waitFor(()=>expect(screen.getByText('Operator not allowed')).toBeInTheDocument());
 });
});
