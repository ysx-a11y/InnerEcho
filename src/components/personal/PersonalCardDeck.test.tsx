// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { PersonalCardDeck } from './PersonalCardDeck';
import type { DossierSummaryContract } from '../../../shared/apiContracts';

describe('PersonalCardDeck Component', () => {
  it('renders cards generated from real dossiers rather than landscape cards', () => {
    const mockDossiers: DossierSummaryContract[] = [
      {
        id: 'dos_826049281a',
        bankIds: ['standard_bdsm_50'],
        createdAt: '2026-11-09T10:00:00.000Z',
        chapter1: {
          nickname: '林深见鹿',
          occupation: '金融分析师',
          personaTrait: '乖乖女',
          avatarUrls: ['https://example.com/avatar.jpg'],
          avatarUrl: 'https://example.com/avatar.jpg',
          age: '26',
          maritalStatus: '未婚',
          hasBoyfriend: '有',
          surfaceTrait: '温和顺从',
          innerDesire: '渴望被完全掌控与束缚',
        },
        archetypeTitle: '暗光解构者',
        archetypeSubtitle: '人设反差与潜意识解构',
        dominanceIndex: 35,
        submissionIndex: 85,
        restraintIndex: 70,
        sensoryThreshold: 80,
      },
    ];

    const onViewDossier = vi.fn();

    render(
      <PersonalCardDeck
        dossiers={mockDossiers}
        onViewDossier={onViewDossier}
      />
    );

    // 验证展示从卷宗生成的角色卡信息
    expect(screen.getByText('林深见鹿')).toBeTruthy();
    expect(screen.getByText('金融分析师')).toBeTruthy();
    expect(screen.getByText('乖乖女')).toBeTruthy();
    expect(screen.getByText('暗光解构者')).toBeTruthy();
    expect(screen.getByText('NO. 6049281A')).toBeTruthy();
    expect(screen.getByText('DOM 支配')).toBeTruthy();
    expect(screen.getByText('35%')).toBeTruthy();
    expect(screen.getByText('SUB 臣服')).toBeTruthy();
    expect(screen.getByText('85%')).toBeTruthy();

    // 验证绝不包含任何毫无关联的风景卡片文案
    expect(screen.queryByText('First Light')).toBeNull();
    expect(screen.queryByText('High Pass')).toBeNull();
    expect(screen.queryByText(/eastern ridges/i)).toBeNull();
    expect(screen.queryByText(/snow/i)).toBeNull();

    // 验证检视详情按钮可正常触发回调
    const viewButton = screen.getByText('检视当前人格卡卷宗详情');
    expect(viewButton).toBeTruthy();
    fireEvent.click(viewButton);
    expect(onViewDossier).toHaveBeenCalledWith(mockDossiers[0]);
  });

  it('renders unawakened placeholder collectible card without landscape when empty', () => {
    const onStartQuiz = vi.fn();

    render(
      <PersonalCardDeck
        dossiers={[]}
        onStartQuiz={onStartQuiz}
      />
    );

    // 验证空档案时展示待唤醒卡槽而非风景
    expect(screen.getAllByText('虚位以待 · 待唤醒人格卡')[0]).toBeTruthy();
    expect(screen.queryByText('First Light')).toBeNull();
    expect(screen.queryByText(/ridges/i)).toBeNull();

    // 点击按钮开启测验
    const startButton = screen.getByText('开启全景测验 · 封印第一张人格卡');
    expect(startButton).toBeTruthy();
    fireEvent.click(startButton);
    expect(onStartQuiz).toHaveBeenCalled();
  });
});
